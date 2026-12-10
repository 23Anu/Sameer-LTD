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
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AttendanceService, MAX_SELFIE_BYTES } from './attendance.service';

function makeFile(overrides: Partial<Express.Multer.File> = {}): Express.Multer.File {
  return {
    fieldname: 'selfie',
    originalname: 'selfie.jpg',
    encoding: '7bit',
    mimetype: 'image/jpeg',
    size: 1024,
    buffer: Buffer.from('jpeg-data'),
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
      deleteObject: jest.fn(),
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

  it('rejects check-in outside geofence radius (500m away) with 422 OUTSIDE_GEOFENCE', async () => {
    const { service } = createService();
    await expect(
      service.checkIn(
        driverA,
        {
          lat: 18.5254, // ~555m north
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

  it('rejects non-image selfie MIME and > 5 MB file', async () => {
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
          idem_key: 'idem-size-1',
        },
        makeFile({ size: MAX_SELFIE_BYTES + 1 }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('maps Prisma P2002 unique violation on check-in to 409 ALREADY_CHECKED_IN (never 500)', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });

    const { service } = createService({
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

    // Crucial: zero updates and zero transaction mutations happened!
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

  it('forbids manual attendance across branches (403) and logs audit when same branch', async () => {
    const { service, prisma, audit } = createService({
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'driver-b', branchId: 'branch-b' }),
      },
    });

    await expect(
      service.createManual(supervisorA, {
        userId: 'driver-b',
        date: '2026-12-11',
        dayStatus: AttendanceDayStatus.PRESENT,
        reason: 'Battery dead',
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
      manualReason: 'Battery dead',
      checkInSelfieKey: null,
      checkOutSelfieKey: null,
    });

    const res = await service.createManual(supervisorA, {
      userId: 'driver-a',
      date: '2026-12-11',
      dayStatus: AttendanceDayStatus.PRESENT,
      reason: 'Battery dead',
    });
    expect(res.id).toBe('att-manual-1');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ATTENDANCE_MANUAL' }),
    );
  });
});
