import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AttendanceDayStatus, Prisma, VerificationStatus } from '@prisma/client';
import { FaceVerificationService } from '../../common/interfaces/face-verification.service.interface';
import { StorageService } from '../../common/interfaces/storage.service.interface';
import { AuthUser } from '../../common/types/auth-user.type';
import { getIstDateString } from '../../common/utils/date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AttendanceService, MAX_SELFIE_BYTES } from './attendance.service';

const VALID_JPEG_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

function makeFile(overrides: Partial<Express.Multer.File> = {}): Express.Multer.File {
  return {
    fieldname: 'selfie',
    originalname: 'selfie.jpg',
    encoding: '7bit',
    mimetype: 'image/jpeg',
    size: VALID_JPEG_BUFFER.length,
    buffer: VALID_JPEG_BUFFER,
    stream: undefined as never,
    destination: '',
    filename: '',
    path: '',
    ...overrides,
  };
}

describe('AttendanceService (D1 security & validation)', () => {
  const driverA: AuthUser = {
    id: 'driver-a',
    branchId: 'branch-a',
    role: 'DRIVER',
    name: 'Driver A',
  };
  const supervisorA: AuthUser = {
    id: 'sup-a',
    branchId: 'branch-a',
    role: 'SUPERVISOR',
    name: 'Supervisor A',
  };
  const mainAdmin: AuthUser = {
    id: 'admin-1',
    branchId: 'branch-a',
    role: 'MAIN_ADMIN',
    name: 'Owner',
  };

  function createService(prismaOverrides: Record<string, unknown> = {}) {
    const prisma = {
      attendance: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        upsert: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      device: {
        upsert: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn(),
      },
      staffGeofence: {
        findMany: jest.fn().mockResolvedValue([
          {
            geofence: {
              id: 'geo-1',
              name: 'Anuj School Gate',
              lat: 18.5204,
              lng: 73.8567,
              radiusM: 100,
              isActive: true,
            },
          },
        ]),
      },
      userShift: {
        findFirst: jest.fn().mockResolvedValue({ shift: { startTime: '06:30', graceMin: 30 } }),
      },
      user: {
        findFirst: jest.fn(),
      },
      auditLog: {
        createMany: jest.fn(),
      },
      $transaction: jest.fn(async (fn: unknown) => {
        if (typeof fn === 'function') {
          return fn(prisma);
        }
        return Promise.all(fn as Promise<unknown>[]);
      }),
      ...prismaOverrides,
    } as unknown as PrismaService;

    const config = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key === 'DEMO_MODE') return true;
        if (key === 'MAX_GPS_ACCURACY_M') return 50;
        return fallback;
      }),
    } as unknown as ConfigService;

    const audit = { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const storage = {
      uploadPrivateObject: jest.fn().mockResolvedValue({ key: 'selfies/test.jpg' }),
      getSignedUrl: jest.fn().mockResolvedValue('/api/v1/files/signed?key=selfies/test.jpg'),
      deleteObject: jest.fn().mockResolvedValue(undefined),
    } as unknown as StorageService;
    const face = {
      verify: jest.fn().mockResolvedValue({ status: 'SKIPPED', provider: 'demo-stub' }),
    } as unknown as FaceVerificationService;

    return {
      service: new AttendanceService(prisma, config, audit, storage, face),
      prisma,
      audit,
      storage,
    };
  }

  it('succeeds on normal inside-geofence check-in with valid JPEG and mock_flag=false', async () => {
    const { service, prisma, storage, audit } = createService();
    (prisma.attendance.create as jest.Mock).mockResolvedValueOnce({
      id: 'att-ok-1',
      userId: driverA.id,
      verification: VerificationStatus.PENDING,
      dayStatus: AttendanceDayStatus.PRESENT,
      checkInSelfieKey: 'selfies/2026-12-11/driver-a-in.jpg',
      checkOutSelfieKey: null,
      checkInDistanceM: 0,
    });

    const result = await service.checkIn(
      driverA,
      {
        lat: 18.5204,
        lng: 73.8567,
        accuracy: 12,
        mock_flag: false,
        device_id: 'pwa-dev-1',
        idem_key: 'idem-happy-1',
      },
      makeFile(),
    );

    expect(result.id).toBe('att-ok-1');
    expect(result.verification).toBe(VerificationStatus.PENDING);
    expect(result.checkInSelfieUrl).toContain('/api/v1/files/signed');
    expect(storage.uploadPrivateObject).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ATTENDANCE_CHECK_IN' }),
    );
  });

  it('rejects check-in outside geofence radius (500m away) with 422 OUTSIDE_GEOFENCE', async () => {
    const { service } = createService();
    await expect(
      service.checkIn(
        driverA,
        {
          lat: 18.5254,
          lng: 73.8567,
          accuracy: 15,
          mock_flag: false,
          device_id: 'dev-1',
          idem_key: 'idem-outside-1',
        },
        makeFile(),
      ),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('rejects mock_flag=true with 422 MOCK_LOCATION', async () => {
    const { service } = createService();
    await expect(
      service.checkIn(
        driverA,
        {
          lat: 18.5204,
          lng: 73.8567,
          accuracy: 15,
          mock_flag: true,
          device_id: 'dev-1',
          idem_key: 'idem-mock-1',
        },
        makeFile(),
      ),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('rejects low GPS accuracy (> 50m) with 422 LOW_ACCURACY', async () => {
    const { service } = createService();
    await expect(
      service.checkIn(
        driverA,
        {
          lat: 18.5204,
          lng: 73.8567,
          accuracy: 75,
          mock_flag: false,
          device_id: 'dev-1',
          idem_key: 'idem-acc-1',
        },
        makeFile(),
      ),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('rejects non-image MIME, spoofed magic bytes, and > 5 MB file', async () => {
    const { service } = createService();

    await expect(
      service.checkIn(
        driverA,
        {
          lat: 18.5204,
          lng: 73.8567,
          accuracy: 10,
          mock_flag: false,
          device_id: 'dev-1',
          idem_key: 'idem-mime-1',
        },
        makeFile({ mimetype: 'application/pdf' }),
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.checkIn(
        driverA,
        {
          lat: 18.5204,
          lng: 73.8567,
          accuracy: 10,
          mock_flag: false,
          device_id: 'dev-1',
          idem_key: 'idem-magic-1',
        },
        makeFile({ mimetype: 'image/jpeg', buffer: Buffer.from('not-a-real-jpeg') }),
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.checkIn(
        driverA,
        {
          lat: 18.5204,
          lng: 73.8567,
          accuracy: 10,
          mock_flag: false,
          device_id: 'dev-1',
          idem_key: 'idem-size-1',
        },
        makeFile({ size: MAX_SELFIE_BYTES + 1 }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('cleans up uploaded selfie and maps Prisma P2002 to 409 ALREADY_CHECKED_IN', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });

    const { service, storage } = createService({
      attendance: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockRejectedValue(p2002),
      },
    });

    await expect(
      service.checkIn(
        driverA,
        {
          lat: 18.5204,
          lng: 73.8567,
          accuracy: 10,
          mock_flag: false,
          device_id: 'dev-1',
          idem_key: 'idem-dup-1',
        },
        makeFile(),
      ),
    ).rejects.toThrow(ConflictException);
    expect(storage.deleteObject).toHaveBeenCalledTimes(1);
  });

  it('returns ATTENDANCE_ALREADY_EXISTS when today row exists without checkInAt (leave/manual)', async () => {
    const { service } = createService({
      attendance: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null) // idempotency lookup
          .mockResolvedValueOnce({ id: 'att-leave', checkInAt: null }),
      },
    });

    try {
      await service.checkIn(
        driverA,
        {
          lat: 18.5204,
          lng: 73.8567,
          accuracy: 10,
          mock_flag: false,
          device_id: 'dev-1',
          idem_key: 'idem-leave-1',
        },
        makeFile(),
      );
      fail('Expected ConflictException');
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).getResponse()).toMatchObject({
        code: 'ATTENDANCE_ALREADY_EXISTS',
      });
    }
  });

  it('blocks check-out on a REJECTED row and resets APPROVED -> PENDING on check-out with audit log', async () => {
    const { service: rejectedSvc } = createService({
      attendance: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({
            id: 'att-rej',
            userId: driverA.id,
            checkInAt: new Date(Date.now() - 5 * 3600 * 1000),
            checkOutAt: null,
            verification: VerificationStatus.REJECTED,
          }),
      },
    });

    await expect(
      rejectedSvc.checkOut(
        driverA,
        {
          lat: 18.5204,
          lng: 73.8567,
          accuracy: 10,
          mock_flag: false,
          device_id: 'dev-1',
          idem_key: 'idem-out-rej',
        },
        makeFile(),
      ),
    ).rejects.toThrow(ConflictException);

    const { service: approvedSvc, prisma, audit } = createService({
      attendance: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({
            id: 'att-app',
            userId: driverA.id,
            checkInAt: new Date(Date.now() - 2 * 3600 * 1000),
            checkOutAt: null,
            dayStatus: AttendanceDayStatus.PRESENT,
            verification: VerificationStatus.APPROVED,
            verifiedBy: 'sup-a',
            verifiedAt: new Date(),
          }),
        update: jest.fn().mockResolvedValue({
          id: 'att-app',
          dayStatus: AttendanceDayStatus.HALF_DAY,
          verification: VerificationStatus.PENDING,
          verifiedBy: null,
          verifiedAt: null,
          rejectReason: null,
          checkInSelfieKey: 'selfies/in.jpg',
          checkOutSelfieKey: 'selfies/out.jpg',
          checkOutDistanceM: 0,
        }),
      },
    });

    const outRes = await approvedSvc.checkOut(
      driverA,
      {
        lat: 18.5204,
        lng: 73.8567,
        accuracy: 10,
        mock_flag: false,
        device_id: 'dev-1',
        idem_key: 'idem-out-app',
      },
      makeFile(),
    );

    expect(outRes.verification).toBe(VerificationStatus.PENDING);
    expect(prisma.attendance.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          verification: VerificationStatus.PENDING,
          verifiedBy: null,
          verifiedAt: null,
          rejectReason: null,
        }),
      }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ATTENDANCE_VERIFICATION_RESET' }),
    );
  });

  it('forbids self-approval in verify, bulkVerify, and createManual for non-MAIN_ADMIN (403)', async () => {
    const { service, prisma } = createService({
      attendance: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'att-sup',
          verification: VerificationStatus.PENDING,
          rejectReason: null,
          user: { id: supervisorA.id, branchId: supervisorA.branchId },
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'att-drv',
            verification: VerificationStatus.PENDING,
            user: { id: driverA.id, branchId: supervisorA.branchId },
          },
          {
            id: 'att-sup',
            verification: VerificationStatus.PENDING,
            user: { id: supervisorA.id, branchId: supervisorA.branchId },
          },
        ]),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: supervisorA.id,
          branchId: supervisorA.branchId,
        }),
      },
    });

    await expect(
      service.verify(supervisorA, 'att-sup', { status: 'APPROVED' }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.attendance.update).not.toHaveBeenCalled();

    await expect(
      service.bulkVerify(supervisorA, { ids: ['att-drv', 'att-sup'], status: 'APPROVED' }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.attendance.updateMany).not.toHaveBeenCalled();

    await expect(
      service.createManual(supervisorA, {
        userId: supervisorA.id,
        date: getIstDateString(new Date()),
        dayStatus: AttendanceDayStatus.PRESENT,
        reason: 'Supervisor trying to self-mark attendance',
      }),
    ).rejects.toThrow(ForbiddenException);

    // MAIN_ADMIN is exempt
    (prisma.attendance.update as jest.Mock).mockResolvedValueOnce({
      id: 'att-admin',
      verification: VerificationStatus.APPROVED,
      checkInSelfieKey: null,
      checkOutSelfieKey: null,
    });
    (prisma.attendance.findUnique as jest.Mock).mockResolvedValueOnce({
      id: 'att-admin',
      verification: VerificationStatus.PENDING,
      rejectReason: null,
      user: { id: mainAdmin.id, branchId: mainAdmin.branchId },
    });
    await expect(
      service.verify(mainAdmin, 'att-admin', { status: 'APPROVED' }),
    ).resolves.toMatchObject({ verification: VerificationStatus.APPROVED });
  });

  it('forbids Branch A supervisor verifying a Branch B attendance row (403)', async () => {
    const { service, prisma } = createService({
      attendance: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'att-b',
          verification: VerificationStatus.PENDING,
          rejectReason: null,
          user: { id: 'driver-b', branchId: 'branch-b' },
        }),
        update: jest.fn(),
      },
    });

    await expect(
      service.verify(supervisorA, 'att-b', { status: 'APPROVED' }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.attendance.update).not.toHaveBeenCalled();
  });

  it('bulkVerify checks EVERY id branch access BEFORE updating any row when Branch A and B ids are mixed', async () => {
    const updateMany = jest.fn();
    const { service, prisma } = createService({
      attendance: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'att-a1',
            verification: VerificationStatus.PENDING,
            user: { id: 'd-a1', branchId: 'branch-a' },
          },
          {
            id: 'att-b1',
            verification: VerificationStatus.PENDING,
            user: { id: 'd-b1', branchId: 'branch-b' },
          },
        ]),
        updateMany,
      },
    });

    await expect(
      service.bulkVerify(supervisorA, { ids: ['att-a1', 'att-b1'], status: 'APPROVED' }),
    ).rejects.toThrow(ForbiddenException);

    expect(updateMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('bulkVerify updates all rows and writes audit logs in one transaction when all belong to actor branch', async () => {
    const { service, prisma } = createService({
      attendance: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'att-a1',
            verification: VerificationStatus.PENDING,
            user: { id: 'd-a1', branchId: 'branch-a' },
          },
          {
            id: 'att-a2',
            verification: VerificationStatus.PENDING,
            user: { id: 'd-a2', branchId: 'branch-a' },
          },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    });

    const result = await service.bulkVerify(supervisorA, {
      ids: ['att-a1', 'att-a2'],
      status: 'APPROVED',
    });

    expect(result.updatedCount).toBe(2);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.attendance.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.auditLog.createMany).toHaveBeenCalledTimes(1);
  });

  it('rejects createManual for future IST date and cross-branch target user', async () => {
    const futureUtc = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const futureIst = getIstDateString(futureUtc);

    const { service, prisma, audit } = createService({
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'driver-b', branchId: 'branch-b' }),
      },
    });

    await expect(
      service.createManual(supervisorA, {
        userId: driverA.id,
        date: futureIst,
        dayStatus: AttendanceDayStatus.PRESENT,
        reason: 'Trying to mark future date manually',
      }),
    ).rejects.toThrow(UnprocessableEntityException);

    await expect(
      service.createManual(supervisorA, {
        userId: 'driver-b',
        date: getIstDateString(new Date()),
        dayStatus: AttendanceDayStatus.PRESENT,
        reason: 'Cross branch manual attempt',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.attendance.upsert).not.toHaveBeenCalled();

    (prisma.user.findFirst as jest.Mock).mockResolvedValueOnce({
      id: 'driver-a',
      branchId: 'branch-a',
    });
    (prisma.attendance.upsert as jest.Mock).mockResolvedValueOnce({
      id: 'att-manual-1',
      dayStatus: AttendanceDayStatus.PRESENT,
      manualReason: 'Phone battery dead verified at depot',
      checkInSelfieKey: null,
      checkOutSelfieKey: null,
    });

    const res = await service.createManual(supervisorA, {
      userId: 'driver-a',
      date: getIstDateString(new Date()),
      dayStatus: AttendanceDayStatus.PRESENT,
      reason: 'Phone battery dead verified at depot',
    });
    expect(res.id).toBe('att-manual-1');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ATTENDANCE_MANUAL' }),
    );
  });
});
