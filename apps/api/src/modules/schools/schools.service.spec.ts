import { ForbiddenException } from '@nestjs/common';
import { AuthUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';
import { SchoolsService } from './schools.service';

describe('SchoolsService (branch scoping)', () => {
  const supA: AuthUser = {
    id: 'sup-a',
    branchId: 'branch-a',
    role: 'SUPERVISOR',
    name: 'Sup A',
  };

  it('throws 403 FORBIDDEN_BRANCH when Branch A actor requests Branch B school overview', async () => {
    const prisma = {
      school: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'school-b',
          branchId: 'branch-b',
          name: 'Greenfield Academy',
          branch: { id: 'branch-b', name: 'Pune West', city: 'Pune' },
          geofences: [],
          routes: [],
        }),
      },
    } as unknown as PrismaService;

    const service = new SchoolsService(prisma);
    await expect(service.getOverview(supA, 'school-b')).rejects.toThrow(ForbiddenException);
  });

  it('throws 403 FORBIDDEN_BRANCH when listing schools with foreign branchId', async () => {
    const prisma = {
      school: { findMany: jest.fn() },
    } as unknown as PrismaService;

    const service = new SchoolsService(prisma);
    await expect(service.list(supA, 'branch-b')).rejects.toThrow(ForbiddenException);
    expect(prisma.school.findMany).not.toHaveBeenCalled();
  });
});
