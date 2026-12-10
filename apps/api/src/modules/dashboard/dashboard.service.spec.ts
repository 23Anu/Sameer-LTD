import { ForbiddenException } from '@nestjs/common';
import { DocumentOwnerType } from '@prisma/client';
import { AuthUser } from '../../common/types/auth-user.type';
import { toIstDateOnly } from '../../common/utils/date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  const branchAAdmin: AuthUser = {
    id: 'ba-a',
    branchId: 'branch-a',
    role: 'BRANCH_ADMIN',
    name: 'Admin A',
  };

  it('throws 403 FORBIDDEN_BRANCH when Branch A admin queries Branch B dashboard summary', async () => {
    const prisma = {} as PrismaService;
    const service = new DashboardService(prisma);
    await expect(service.getSummary(branchAAdmin, 'branch-b')).rejects.toThrow(ForbiddenException);
  });

  it('computes branch-scoped KPIs and document alert severities without fee data', async () => {
    const todayIst = toIstDateOnly(new Date());
    const overdueDate = new Date(todayIst.getTime() - 5 * 86_400_000);
    const soonDate = new Date(todayIst.getTime() + 3 * 86_400_000);

    const prisma = {
      user: {
        count: jest.fn().mockResolvedValue(20),
        findMany: jest.fn().mockResolvedValue([{ id: 'u1', name: 'Ravi Sharma', branchId: 'branch-a' }]),
      },
      attendance: {
        count: jest.fn().mockResolvedValueOnce(16).mockResolvedValueOnce(4),
      },
      leave: {
        count: jest.fn().mockResolvedValue(1),
      },
      school: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'sch-1',
            name: 'Anuj School',
            branchId: 'branch-a',
            branch: { id: 'branch-a', name: 'Pune East' },
            routes: [{ busId: 'b1', assignments: [{ userId: 'u1' }] }],
          },
        ]),
      },
      document: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'd1',
            ownerType: DocumentOwnerType.STAFF,
            ownerId: 'u1',
            docType: 'Driving License',
            expiryDate: overdueDate,
          },
          {
            id: 'd2',
            ownerType: DocumentOwnerType.BUS,
            ownerId: 'b1',
            docType: 'Bus Insurance',
            expiryDate: soonDate,
          },
        ]),
      },
      bus: {
        findMany: jest.fn().mockResolvedValue([{ id: 'b1', regNo: 'MH12AB1230', branchId: 'branch-a' }]),
      },
    } as unknown as PrismaService;

    const service = new DashboardService(prisma);
    const summary = await service.getSummary(branchAAdmin);

    expect(summary.kpis).toEqual({
      staffPresentToday: 16,
      staffTotal: 20,
      pendingVerifications: 4,
      leavesToday: 1,
      docsExpiring30d: 2,
    });
    expect(summary.schools[0]).toEqual({
      id: 'sch-1',
      name: 'Anuj School',
      branchId: 'branch-a',
      branchName: 'Pune East',
      busCount: 1,
      staffCount: 1,
    });
    expect(summary.documentAlerts.map((a) => ({ owner: a.ownerName, severity: a.severity }))).toEqual([
      { owner: 'Ravi Sharma', severity: 'danger' },
      { owner: 'MH12AB1230', severity: 'warning' },
    ]);
  });
});
