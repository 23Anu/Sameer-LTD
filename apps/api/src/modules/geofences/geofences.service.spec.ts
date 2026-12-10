import { ForbiddenException } from '@nestjs/common';
import { AuthUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { GeofencesService } from './geofences.service';

describe('GeofencesService (branch access)', () => {
  it('rejects cross-branch geofence update with 403 FORBIDDEN_BRANCH', async () => {
    const prisma = {
      geofence: {
        findUnique: jest.fn().mockResolvedValue({ id: 'g1', branchId: 'branch-b' }),
        update: jest.fn(),
      },
    } as unknown as PrismaService;
    const audit = { log: jest.fn() } as unknown as AuditService;

    const service = new GeofencesService(prisma, audit);
    const branchAAdmin: AuthUser = {
      id: 'ba-1',
      branchId: 'branch-a',
      role: 'BRANCH_ADMIN',
      name: 'Admin A',
    };

    await expect(service.update(branchAAdmin, 'g1', { radiusM: 150 })).rejects.toThrow(
      ForbiddenException,
    );
    expect(prisma.geofence.update).not.toHaveBeenCalled();
  });
});
