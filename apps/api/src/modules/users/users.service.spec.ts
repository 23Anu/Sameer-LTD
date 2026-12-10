import { ForbiddenException } from '@nestjs/common';
import { AuthUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UsersService } from './users.service';

describe('UsersService (branch scope)', () => {
  const supA: AuthUser = {
    id: 'sup-a',
    branchId: 'branch-a',
    role: 'SUPERVISOR',
    name: 'Supervisor A',
  };

  it('forbids Branch A supervisor reading Branch B user by id (403)', async () => {
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'driver-b',
          branchId: 'branch-b',
          role: 'DRIVER',
          name: 'Driver B',
        }),
      },
    } as unknown as PrismaService;
    const audit = { log: jest.fn() } as unknown as AuditService;

    const service = new UsersService(prisma, audit);
    await expect(service.findOne(supA, 'driver-b')).rejects.toThrow(ForbiddenException);
  });
});
