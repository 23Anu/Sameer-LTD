import { Injectable } from '@nestjs/common';
import {
  AttendanceDayStatus,
  DocumentOwnerType,
  LeaveStatus,
  UserRole,
  VerificationStatus,
} from '@prisma/client';
import { assertBranchAccess } from '../../common/guards/branch-scope.guard';
import { AuthUser } from '../../common/types/auth-user.type';
import { toIstDateOnly } from '../../common/utils/date.util';
import { PrismaService } from '../../prisma/prisma.service';

const STAFF_ROLES: UserRole[] = [
  UserRole.DRIVER,
  UserRole.CONDUCTOR,
  UserRole.ATTENDANT,
  UserRole.SUPERVISOR,
];

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(actor: AuthUser, branchId?: string) {
    if (branchId) {
      assertBranchAccess(actor, branchId);
    }

    const effectiveBranchId =
      actor.role === 'MAIN_ADMIN' ? (branchId ?? undefined) : actor.branchId;

    const now = new Date();
    const todayIst = toIstDateOnly(now);
    const thirtyDaysLater = new Date(todayIst.getTime() + 30 * 86_400_000);

    const userBranchFilter = effectiveBranchId ? { branchId: effectiveBranchId } : {};

    const [
      staffTotal,
      staffPresentToday,
      pendingVerifications,
      leavesToday,
      schools,
      expiringDocs,
      branchUsers,
      branchBuses,
    ] = await Promise.all([
      this.prisma.user.count({
        where: {
          ...userBranchFilter,
          deletedAt: null,
          isActive: true,
          role: { in: STAFF_ROLES },
        },
      }),
      this.prisma.attendance.count({
        where: {
          date: todayIst,
          dayStatus: { in: [AttendanceDayStatus.PRESENT, AttendanceDayStatus.LATE, AttendanceDayStatus.HALF_DAY] },
          verification: { not: VerificationStatus.REJECTED },
          user: { ...userBranchFilter, deletedAt: null },
        },
      }),
      this.prisma.attendance.count({
        where: {
          verification: VerificationStatus.PENDING,
          user: { ...userBranchFilter, deletedAt: null },
        },
      }),
      this.prisma.leave.count({
        where: {
          status: LeaveStatus.APPROVED,
          fromDate: { lte: todayIst },
          toDate: { gte: todayIst },
          user: { ...userBranchFilter, deletedAt: null },
        },
      }),
      this.prisma.school.findMany({
        where: { deletedAt: null, ...userBranchFilter },
        orderBy: { name: 'asc' },
        include: {
          branch: { select: { id: true, name: true } },
          routes: {
            select: {
              busId: true,
              assignments: {
                where: { effectiveTo: null },
                select: { userId: true },
              },
            },
          },
        },
      }),
      this.prisma.document.findMany({
        where: {
          expiryDate: { not: null, lte: thirtyDaysLater },
        },
        orderBy: { expiryDate: 'asc' },
      }),
      this.prisma.user.findMany({
        where: { deletedAt: null, ...userBranchFilter },
        select: { id: true, name: true, branchId: true },
      }),
      this.prisma.bus.findMany({
        where: { deletedAt: null, ...userBranchFilter },
        select: { id: true, regNo: true, branchId: true },
      }),
    ]);

    const userMap = new Map(branchUsers.map((u) => [u.id, u]));
    const busMap = new Map(branchBuses.map((b) => [b.id, b]));

    const documentAlerts = expiringDocs
      .map((doc) => {
        if (!doc.expiryDate) return null;
        const diffDays = Math.round((doc.expiryDate.getTime() - todayIst.getTime()) / 86_400_000);

        if (doc.ownerType === DocumentOwnerType.STAFF) {
          const owner = userMap.get(doc.ownerId);
          if (!owner) return null;
          return {
            id: doc.id,
            ownerType: doc.ownerType,
            ownerId: doc.ownerId,
            ownerName: owner.name,
            docType: doc.docType,
            expiryDate: doc.expiryDate.toISOString().slice(0, 10),
            daysRemaining: diffDays,
            severity: diffDays < 0 ? 'danger' : diffDays <= 15 ? 'warning' : 'info',
          };
        }

        const bus = busMap.get(doc.ownerId);
        if (!bus) return null;
        return {
          id: doc.id,
          ownerType: doc.ownerType,
          ownerId: doc.ownerId,
          ownerName: bus.regNo,
          docType: doc.docType,
          expiryDate: doc.expiryDate.toISOString().slice(0, 10),
          daysRemaining: diffDays,
          severity: diffDays < 0 ? 'danger' : diffDays <= 15 ? 'warning' : 'info',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const schoolCards = schools.map((s) => {
      const busIds = new Set<string>();
      const staffIds = new Set<string>();
      for (const r of s.routes) {
        if (r.busId) busIds.add(r.busId);
        for (const a of r.assignments) staffIds.add(a.userId);
      }
      return {
        id: s.id,
        name: s.name,
        branchId: s.branchId,
        branchName: s.branch.name,
        busCount: busIds.size,
        staffCount: staffIds.size,
      };
    });

    return {
      istDate: todayIst.toISOString().slice(0, 10),
      kpis: {
        staffPresentToday,
        staffTotal,
        pendingVerifications,
        leavesToday,
        docsExpiring30d: documentAlerts.length,
      },
      schools: schoolCards,
      documentAlerts,
    };
  }
}
