import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Attendance,
  AttendanceSource,
  DeviceStatus,
  Prisma,
  VerificationStatus,
} from '@prisma/client';
import { assertBranchAccess } from '../../common/guards/branch-scope.guard';
import {
  FACE_VERIFICATION_SERVICE,
  FaceVerificationService,
} from '../../common/interfaces/face-verification.service.interface';
import {
  STORAGE_SERVICE,
  StorageService,
} from '../../common/interfaces/storage.service.interface';
import { AuthUser } from '../../common/types/auth-user.type';
import { getIstDateString, toIstDateOnly } from '../../common/utils/date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { haversineDistanceMeters } from '../geofences/haversine.util';
import {
  evaluateCheckInStatus,
  evaluateCheckOutDayStatus,
} from './attendance-rules.util';
import {
  BulkVerifyAttendanceDto,
  ListAttendanceQueryDto,
  ManualAttendanceDto,
  MyAttendanceQueryDto,
  PunchAttendanceDto,
  VerifyAttendanceDto,
} from './dto/attendance.dto';

export const ALLOWED_SELFIE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_SELFIE_BYTES = 5 * 1024 * 1024;

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    @Inject(STORAGE_SERVICE) private readonly storageService: StorageService,
    @Inject(FACE_VERIFICATION_SERVICE)
    private readonly faceVerificationService: FaceVerificationService,
  ) {}

  async checkIn(
    actor: AuthUser,
    dto: PunchAttendanceDto,
    file: Express.Multer.File | undefined,
    ip?: string,
  ) {
    // 1. Idempotency check
    const idempotentMatch = await this.prisma.attendance.findUnique({
      where: { checkInIdemKey: dto.idem_key },
    });
    if (idempotentMatch) {
      if (idempotentMatch.userId !== actor.id) {
        throw new ConflictException({
          code: 'IDEMPOTENCY_CONFLICT',
          message: 'Idempotency key belongs to another user',
        });
      }
      return this.attachSignedSelfies(idempotentMatch);
    }

    // Validate selfie upload (MIME, <= 5 MB, and magic bytes)
    const ext = this.validateSelfieFile(file);

    // 2. Device ID check (log in demo mode, do not block)
    await this.handleDeviceBinding(actor.id, dto.device_id);

    // 3. Mock location & GPS accuracy limit
    this.validateGpsIntegrity(dto.mock_flag, dto.accuracy);

    // 4. Haversine geofence check (server-side)
    const closest = await this.validateInsideAssignedGeofence(actor.id, dto.lat, dto.lng);

    // 5. Duplicate check-in today (IST calendar date)
    const now = new Date();
    const istDate = toIstDateOnly(now);
    const istDateStr = getIstDateString(now);

    const existingToday = await this.prisma.attendance.findUnique({
      where: { userId_date: { userId: actor.id, date: istDate } },
    });
    if (existingToday) {
      if (existingToday.checkInAt) {
        throw new ConflictException({
          code: 'ALREADY_CHECKED_IN',
          message: 'Already checked in today',
        });
      }
      throw new ConflictException({
        code: 'ATTENDANCE_ALREADY_EXISTS',
        message: 'Attendance record already exists for today (leave or manual entry)',
      });
    }

    // 6. Server UTC timestamp -> LATE rule against active shift
    const activeShift = await this.prisma.userShift.findFirst({
      where: {
        userId: actor.id,
        effectiveFrom: { lte: istDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: istDate } }],
      },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' },
    });

    const shiftStart = activeShift?.shift.startTime ?? '06:30';
    const graceMin = activeShift?.shift.graceMin ?? 30;
    const { dayStatus, flags } = evaluateCheckInStatus(now, shiftStart, graceMin);

    if (dto.accuracy > 30) {
      flags.push('LOW_ACCURACY_WARN');
    }

    // 7. Upload selfie to private storage
    const selfieKey = `selfies/${istDateStr}/${actor.id}-in-${now.getTime()}.${ext}`;
    await this.storageService.uploadPrivateObject({
      key: selfieKey,
      body: file!.buffer,
      contentType: file!.mimetype,
    });

    // 8. Face verification hook (SKIPPED in demo)
    const faceResult = await this.faceVerificationService.verify(selfieKey);

    // 9. Insert attendance handling P2002 unique violations cleanly & cleaning orphan upload
    let record: Attendance;
    try {
      record = await this.prisma.attendance.create({
        data: {
          userId: actor.id,
          date: istDate,
          geofenceId: closest.geofence.id,
          checkInAt: now,
          checkInLat: dto.lat,
          checkInLng: dto.lng,
          checkInAccuracyM: dto.accuracy,
          checkInSelfieKey: selfieKey,
          checkInDistanceM: Math.round(closest.distanceM * 100) / 100,
          checkInIdemKey: dto.idem_key,
          deviceId: dto.device_id,
          source: AttendanceSource.APP,
          dayStatus,
          verification: VerificationStatus.PENDING,
          faceCheck: faceResult.status,
          flags,
        },
      });
    } catch (error) {
      await this.storageService.deleteObject(selfieKey).catch(() => undefined);

      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const retryByIdem = await this.prisma.attendance.findUnique({
          where: { checkInIdemKey: dto.idem_key },
        });
        if (retryByIdem && retryByIdem.userId === actor.id) {
          return this.attachSignedSelfies(retryByIdem);
        }
        const concurrentRow = await this.prisma.attendance.findUnique({
          where: { userId_date: { userId: actor.id, date: istDate } },
        });
        if (concurrentRow && !concurrentRow.checkInAt) {
          throw new ConflictException({
            code: 'ATTENDANCE_ALREADY_EXISTS',
            message: 'Attendance record already exists for today (leave or manual entry)',
          });
        }
        throw new ConflictException({
          code: 'ALREADY_CHECKED_IN',
          message: 'Already checked in today',
        });
      }
      throw error;
    }

    // 10. Audit log
    await this.auditService.log({
      actorId: actor.id,
      action: 'ATTENDANCE_CHECK_IN',
      entity: 'attendance',
      entityId: record.id,
      after: {
        date: istDateStr,
        geofenceId: closest.geofence.id,
        distanceM: record.checkInDistanceM,
        dayStatus: record.dayStatus,
      },
      ip: ip ?? null,
    });

    return this.attachSignedSelfies(record);
  }

  async checkOut(
    actor: AuthUser,
    dto: PunchAttendanceDto,
    file: Express.Multer.File | undefined,
    ip?: string,
  ) {
    // 1. Idempotency check
    const idempotentMatch = await this.prisma.attendance.findUnique({
      where: { checkOutIdemKey: dto.idem_key },
    });
    if (idempotentMatch) {
      if (idempotentMatch.userId !== actor.id) {
        throw new ConflictException({
          code: 'IDEMPOTENCY_CONFLICT',
          message: 'Idempotency key belongs to another user',
        });
      }
      return this.attachSignedSelfies(idempotentMatch);
    }

    const ext = this.validateSelfieFile(file);
    await this.handleDeviceBinding(actor.id, dto.device_id);
    this.validateGpsIntegrity(dto.mock_flag, dto.accuracy);
    const closest = await this.validateInsideAssignedGeofence(actor.id, dto.lat, dto.lng);

    const now = new Date();
    const istDate = toIstDateOnly(now);
    const istDateStr = getIstDateString(now);

    const existingToday = await this.prisma.attendance.findUnique({
      where: { userId_date: { userId: actor.id, date: istDate } },
    });

    if (!existingToday || !existingToday.checkInAt) {
      throw new ConflictException({
        code: 'NOT_CHECKED_IN',
        message: 'Cannot check out before checking in today',
      });
    }
    if (existingToday.verification === VerificationStatus.REJECTED) {
      throw new ConflictException({
        code: 'ATTENDANCE_REJECTED',
        message:
          'Cannot check out on a rejected attendance record; ask your supervisor for manual attendance',
      });
    }
    if (existingToday.checkOutAt) {
      throw new ConflictException({
        code: 'ALREADY_CHECKED_OUT',
        message: 'Already checked out today',
      });
    }

    const updatedDayStatus = evaluateCheckOutDayStatus(
      existingToday.checkInAt,
      now,
      existingToday.dayStatus,
    );
    const wasAlreadyVerified = existingToday.verification !== VerificationStatus.PENDING;

    const selfieKey = `selfies/${istDateStr}/${actor.id}-out-${now.getTime()}.${ext}`;
    await this.storageService.uploadPrivateObject({
      key: selfieKey,
      body: file!.buffer,
      contentType: file!.mimetype,
    });

    let updated: Attendance;
    try {
      updated = await this.prisma.attendance.update({
        where: { id: existingToday.id },
        data: {
          checkOutAt: now,
          checkOutLat: dto.lat,
          checkOutLng: dto.lng,
          checkOutAccuracyM: dto.accuracy,
          checkOutSelfieKey: selfieKey,
          checkOutDistanceM: Math.round(closest.distanceM * 100) / 100,
          checkOutIdemKey: dto.idem_key,
          dayStatus: updatedDayStatus,
          ...(wasAlreadyVerified
            ? {
                verification: VerificationStatus.PENDING,
                verifiedBy: null,
                verifiedAt: null,
                rejectReason: null,
              }
            : {}),
        },
      });
    } catch (error) {
      await this.storageService.deleteObject(selfieKey).catch(() => undefined);

      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const retryByIdem = await this.prisma.attendance.findUnique({
          where: { checkOutIdemKey: dto.idem_key },
        });
        if (retryByIdem && retryByIdem.userId === actor.id) {
          return this.attachSignedSelfies(retryByIdem);
        }
        throw new ConflictException({
          code: 'ALREADY_CHECKED_OUT',
          message: 'Already checked out today',
        });
      }
      throw error;
    }

    if (wasAlreadyVerified) {
      await this.auditService.log({
        actorId: actor.id,
        action: 'ATTENDANCE_VERIFICATION_RESET',
        entity: 'attendance',
        entityId: updated.id,
        before: {
          verification: existingToday.verification,
          verifiedBy: existingToday.verifiedBy,
          verifiedAt: existingToday.verifiedAt,
          dayStatus: existingToday.dayStatus,
        },
        after: {
          verification: VerificationStatus.PENDING,
          verifiedBy: null,
          verifiedAt: null,
          dayStatus: updated.dayStatus,
        },
        ip: ip ?? null,
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      action: 'ATTENDANCE_CHECK_OUT',
      entity: 'attendance',
      entityId: updated.id,
      before: { dayStatus: existingToday.dayStatus },
      after: {
        dayStatus: updated.dayStatus,
        distanceM: updated.checkOutDistanceM,
      },
      ip: ip ?? null,
    });

    return this.attachSignedSelfies(updated);
  }

  async getToday(actor: AuthUser) {
    const now = new Date();
    const istDate = toIstDateOnly(now);
    const istDateStr = getIstDateString(now);

    const [attendance, geofences, assignment, shift] = await Promise.all([
      this.prisma.attendance.findUnique({
        where: { userId_date: { userId: actor.id, date: istDate } },
      }),
      this.prisma.staffGeofence.findMany({
        where: { userId: actor.id, geofence: { isActive: true } },
        include: { geofence: true },
      }),
      this.prisma.assignment.findFirst({
        where: { userId: actor.id, effectiveTo: null },
        include: { bus: true, route: { include: { school: true } } },
      }),
      this.prisma.userShift.findFirst({
        where: { userId: actor.id, effectiveTo: null },
        include: { shift: true },
      }),
    ]);

    return {
      istDate: istDateStr,
      attendance: attendance ? await this.attachSignedSelfies(attendance) : null,
      geofences: geofences.map((g) => g.geofence),
      assignment,
      shift: shift?.shift ?? null,
    };
  }

  async getMyHistory(actor: AuthUser, query: MyAttendanceQueryDto) {
    const monthStr = query.month ?? getIstDateString(new Date()).slice(0, 7);
    const [year, month] = monthStr.split('-').map(Number);
    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month, 1));

    const rows = await this.prisma.attendance.findMany({
      where: {
        userId: actor.id,
        date: { gte: startDate, lt: endDate },
      },
      orderBy: { date: 'desc' },
    });

    return Promise.all(rows.map((r) => this.attachSignedSelfies(r)));
  }

  async list(actor: AuthUser, query: ListAttendanceQueryDto) {
    if (query.branchId) {
      assertBranchAccess(actor, query.branchId);
    }

    const effectiveBranchId =
      actor.role === 'MAIN_ADMIN' ? (query.branchId ?? undefined) : actor.branchId;

    const istDate = query.date ? new Date(`${query.date}T00:00:00.000Z`) : undefined;

    const where: Prisma.AttendanceWhereInput = {
      date: istDate,
      verification: query.status,
      user: effectiveBranchId ? { branchId: effectiveBranchId } : undefined,
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.attendance.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: [{ date: 'desc' }, { checkInAt: 'desc' }],
        include: {
          user: {
            select: {
              id: true,
              name: true,
              role: true,
              phone: true,
              branchId: true,
              branch: { select: { id: true, name: true } },
            },
          },
          geofence: { select: { id: true, name: true, lat: true, lng: true, radiusM: true } },
        },
      }),
      this.prisma.attendance.count({ where }),
    ]);

    const itemsWithUrls = await Promise.all(items.map((item) => this.attachSignedSelfies(item)));
    return {
      items: itemsWithUrls,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async verify(actor: AuthUser, id: string, dto: VerifyAttendanceDto, ip?: string) {
    if (dto.status === 'REJECTED' && (!dto.reason || dto.reason.trim().length < 2)) {
      throw new BadRequestException({
        code: 'REJECT_REASON_REQUIRED',
        message: 'Reason is required when rejecting attendance',
      });
    }

    const existing = await this.prisma.attendance.findUnique({
      where: { id },
      include: { user: { select: { id: true, branchId: true } } },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'ATTENDANCE_NOT_FOUND',
        message: 'Attendance record not found',
      });
    }

    assertBranchAccess(actor, existing.user.branchId);
    this.assertNotSelfAttendanceAction(actor, existing.user.id);

    const now = new Date();
    const updated = await this.prisma.attendance.update({
      where: { id },
      data: {
        verification: dto.status,
        verifiedBy: actor.id,
        verifiedAt: now,
        rejectReason: dto.status === 'REJECTED' ? dto.reason!.trim() : null,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: dto.status === 'APPROVED' ? 'ATTENDANCE_APPROVE' : 'ATTENDANCE_REJECT',
      entity: 'attendance',
      entityId: id,
      before: { verification: existing.verification, rejectReason: existing.rejectReason },
      after: { verification: updated.verification, rejectReason: updated.rejectReason },
      ip: ip ?? null,
    });

    return this.attachSignedSelfies(updated);
  }

  async bulkVerify(actor: AuthUser, dto: BulkVerifyAttendanceDto, ip?: string) {
    if (dto.status === 'REJECTED' && (!dto.reason || dto.reason.trim().length < 2)) {
      throw new BadRequestException({
        code: 'REJECT_REASON_REQUIRED',
        message: 'Reason is required when rejecting attendance',
      });
    }

    // 1. Load ALL requested rows first
    const rows = await this.prisma.attendance.findMany({
      where: { id: { in: dto.ids } },
      include: { user: { select: { id: true, branchId: true } } },
    });

    if (rows.length !== dto.ids.length) {
      throw new NotFoundException({
        code: 'ATTENDANCE_NOT_FOUND',
        message: 'One or more attendance records were not found',
      });
    }

    // 2. Check branch access AND non-self-approval for EVERY id BEFORE updating any row
    for (const row of rows) {
      assertBranchAccess(actor, row.user.branchId);
      this.assertNotSelfAttendanceAction(actor, row.user.id);
    }

    // 3. Perform all updates + audit logs inside one transaction
    const now = new Date();
    const rejectReason = dto.status === 'REJECTED' ? dto.reason!.trim() : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.attendance.updateMany({
        where: { id: { in: dto.ids } },
        data: {
          verification: dto.status,
          verifiedBy: actor.id,
          verifiedAt: now,
          rejectReason,
        },
      });

      await tx.auditLog.createMany({
        data: rows.map((row) => ({
          actorId: actor.id,
          action: dto.status === 'APPROVED' ? 'ATTENDANCE_BULK_APPROVE' : 'ATTENDANCE_BULK_REJECT',
          entity: 'attendance',
          entityId: row.id,
          before: { verification: row.verification },
          after: { verification: dto.status, rejectReason },
          ip: ip ?? null,
        })),
      });
    });

    return {
      updatedCount: rows.length,
      status: dto.status,
      ids: dto.ids,
    };
  }

  async createManual(actor: AuthUser, dto: ManualAttendanceDto, ip?: string) {
    const istDateStr = dto.date.slice(0, 10);
    const todayIstStr = getIstDateString(new Date());
    if (istDateStr > todayIstStr) {
      throw new UnprocessableEntityException({
        code: 'FUTURE_DATE_NOT_ALLOWED',
        message: 'Manual attendance cannot be marked for a future IST date',
      });
    }

    // TODO(D5): block manual attendance edits once payroll for that month is LOCKED

    const targetUser = await this.prisma.user.findFirst({
      where: { id: dto.userId, deletedAt: null },
      select: { id: true, branchId: true },
    });
    if (!targetUser) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Target staff user not found',
      });
    }

    assertBranchAccess(actor, targetUser.branchId);
    this.assertNotSelfAttendanceAction(actor, targetUser.id);

    const istDate = new Date(`${istDateStr}T00:00:00.000Z`);
    const now = new Date();

    const checkInAt = dto.checkInTimeIst
      ? new Date(`${istDateStr}T${dto.checkInTimeIst}:00.000+05:30`)
      : null;
    const checkOutAt = dto.checkOutTimeIst
      ? new Date(`${istDateStr}T${dto.checkOutTimeIst}:00.000+05:30`)
      : null;

    const existing = await this.prisma.attendance.findUnique({
      where: { userId_date: { userId: dto.userId, date: istDate } },
    });

    const record = await this.prisma.attendance.upsert({
      where: { userId_date: { userId: dto.userId, date: istDate } },
      update: {
        dayStatus: dto.dayStatus,
        source: AttendanceSource.MANUAL,
        verification: VerificationStatus.APPROVED,
        verifiedBy: actor.id,
        verifiedAt: now,
        manualReason: dto.reason.trim(),
        checkInAt: checkInAt ?? existing?.checkInAt ?? null,
        checkOutAt: checkOutAt ?? existing?.checkOutAt ?? null,
      },
      create: {
        userId: dto.userId,
        date: istDate,
        dayStatus: dto.dayStatus,
        source: AttendanceSource.MANUAL,
        verification: VerificationStatus.APPROVED,
        verifiedBy: actor.id,
        verifiedAt: now,
        manualReason: dto.reason.trim(),
        checkInAt,
        checkOutAt,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'ATTENDANCE_MANUAL',
      entity: 'attendance',
      entityId: record.id,
      before: existing ? { dayStatus: existing.dayStatus, source: existing.source } : null,
      after: {
        userId: dto.userId,
        date: istDateStr,
        dayStatus: record.dayStatus,
        manualReason: record.manualReason,
      },
      ip: ip ?? null,
    });

    return this.attachSignedSelfies(record);
  }

  private assertNotSelfAttendanceAction(actor: AuthUser, targetUserId: string): void {
    if (actor.role !== 'MAIN_ADMIN' && actor.id === targetUserId) {
      throw new ForbiddenException({
        code: 'SELF_APPROVAL_FORBIDDEN',
        message: 'You cannot verify or manually mark your own attendance',
      });
    }
  }

  private validateSelfieFile(file: Express.Multer.File | undefined): string {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException({
        code: 'SELFIE_REQUIRED',
        message: 'Live selfie image is required',
      });
    }
    if (!ALLOWED_SELFIE_MIMES.has(file.mimetype)) {
      throw new BadRequestException({
        code: 'INVALID_FILE_TYPE',
        message: 'Selfie must be a JPEG, PNG, or WEBP image',
      });
    }
    if (file.size > MAX_SELFIE_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'Selfie image must not exceed 5 MB',
      });
    }

    const buf = file.buffer;
    if (file.mimetype === 'image/jpeg') {
      const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      if (!isJpeg) {
        throw new BadRequestException({
          code: 'INVALID_FILE_CONTENT',
          message: 'File content does not match JPEG magic bytes',
        });
      }
      return 'jpg';
    }

    if (file.mimetype === 'image/png') {
      const isPng =
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a;
      if (!isPng) {
        throw new BadRequestException({
          code: 'INVALID_FILE_CONTENT',
          message: 'File content does not match PNG magic bytes',
        });
      }
      return 'png';
    }

    const isWebp =
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isWebp) {
      throw new BadRequestException({
        code: 'INVALID_FILE_CONTENT',
        message: 'File content does not match WEBP magic bytes',
      });
    }
    return 'webp';
  }

  private async handleDeviceBinding(userId: string, deviceId: string): Promise<void> {
    const demoMode = this.configService.get<boolean>('DEMO_MODE', false);
    this.logger.log(`Attendance punch device=${deviceId} user=${userId} demoMode=${demoMode}`);

    if (demoMode) {
      await this.prisma.device.upsert({
        where: { userId_deviceId: { userId, deviceId } },
        update: {},
        create: {
          userId,
          deviceId,
          status: DeviceStatus.ACTIVE,
        },
      });
      return;
    }

    const bound = await this.prisma.device.findUnique({
      where: { userId_deviceId: { userId, deviceId } },
    });
    if (!bound || bound.status !== DeviceStatus.ACTIVE) {
      throw new ForbiddenException({
        code: 'DEVICE_MISMATCH',
        message: 'Device is not approved for this account',
      });
    }
  }

  private validateGpsIntegrity(mockFlag: boolean, accuracy: number): void {
    if (mockFlag) {
      throw new UnprocessableEntityException({
        code: 'MOCK_LOCATION',
        message: 'Mock location is not permitted',
      });
    }
    const maxAccuracyM = this.configService.get<number>('MAX_GPS_ACCURACY_M', 50);
    if (accuracy > maxAccuracyM) {
      throw new UnprocessableEntityException({
        code: 'LOW_ACCURACY',
        message: `GPS accuracy (${accuracy}m) exceeds allowed ${maxAccuracyM}m limit`,
        details: { accuracy, maxAccuracyM },
      });
    }
  }

  private async validateInsideAssignedGeofence(userId: string, lat: number, lng: number) {
    const assigned = await this.prisma.staffGeofence.findMany({
      where: {
        userId,
        geofence: { isActive: true },
      },
      include: { geofence: true },
    });

    if (assigned.length === 0) {
      throw new UnprocessableEntityException({
        code: 'OUTSIDE_GEOFENCE',
        message: 'No active geofence assigned to this user',
      });
    }

    let closest = {
      geofence: assigned[0].geofence,
      distanceM: haversineDistanceMeters(
        lat,
        lng,
        assigned[0].geofence.lat,
        assigned[0].geofence.lng,
      ),
    };

    for (let i = 1; i < assigned.length; i++) {
      const g = assigned[i].geofence;
      const dist = haversineDistanceMeters(lat, lng, g.lat, g.lng);
      if (dist < closest.distanceM) {
        closest = { geofence: g, distanceM: dist };
      }
    }

    if (closest.distanceM > closest.geofence.radiusM) {
      throw new UnprocessableEntityException({
        code: 'OUTSIDE_GEOFENCE',
        message: 'You are outside the allowed geofence area',
        details: {
          distanceM: Math.round(closest.distanceM),
          radiusM: closest.geofence.radiusM,
          geofenceName: closest.geofence.name,
        },
      });
    }

    return closest;
  }

  private async attachSignedSelfies<
    T extends { checkInSelfieKey: string | null; checkOutSelfieKey: string | null },
  >(row: T): Promise<T & { checkInSelfieUrl: string | null; checkOutSelfieUrl: string | null }> {
    const [checkInSelfieUrl, checkOutSelfieUrl] = await Promise.all([
      row.checkInSelfieKey ? this.storageService.getSignedUrl(row.checkInSelfieKey) : null,
      row.checkOutSelfieKey ? this.storageService.getSignedUrl(row.checkOutSelfieKey) : null,
    ]);
    return {
      ...row,
      checkInSelfieUrl,
      checkOutSelfieUrl,
    };
  }
}
