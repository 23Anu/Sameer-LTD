import { Injectable, NotFoundException } from '@nestjs/common';
import { assertBranchAccess } from '../../common/guards/branch-scope.guard';
import { AuthUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SchoolsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AuthUser, branchId?: string) {
    if (branchId) {
      assertBranchAccess(actor, branchId);
    }

    const effectiveBranchId =
      actor.role === 'MAIN_ADMIN' ? (branchId ?? undefined) : actor.branchId;

    const schools = await this.prisma.school.findMany({
      where: { deletedAt: null, branchId: effectiveBranchId },
      orderBy: { name: 'asc' },
      include: {
        branch: { select: { id: true, name: true } },
        routes: {
          select: {
            id: true,
            busId: true,
            assignments: {
              where: { effectiveTo: null },
              select: { userId: true },
            },
          },
        },
      },
    });

    return schools.map((s) => {
      const busIds = new Set<string>();
      const staffIds = new Set<string>();
      for (const r of s.routes) {
        if (r.busId) busIds.add(r.busId);
        for (const a of r.assignments) {
          staffIds.add(a.userId);
        }
      }
      return {
        id: s.id,
        name: s.name,
        branchId: s.branchId,
        branchName: s.branch.name,
        contactPerson: s.contactPerson,
        phone: s.phone,
        address: s.address,
        busCount: busIds.size,
        routeCount: s.routes.length,
        staffCount: staffIds.size,
      };
    });
  }

  async getOverview(actor: AuthUser, schoolId: string) {
    const school = await this.prisma.school.findFirst({
      where: { id: schoolId, deletedAt: null },
      include: {
        branch: { select: { id: true, name: true, city: true } },
        geofences: { where: { isActive: true } },
        routes: {
          orderBy: { name: 'asc' },
          include: {
            bus: true,
            assignments: {
              where: { effectiveTo: null },
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    role: true,
                    phone: true,
                    isActive: true,
                    deletedAt: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!school) {
      throw new NotFoundException({
        code: 'SCHOOL_NOT_FOUND',
        message: 'School not found',
      });
    }

    assertBranchAccess(actor, school.branchId);

    const busMap = new Map<
      string,
      {
        id: string;
        regNo: string;
        model: string;
        capacity: number;
        status: string;
        odometerKm: number;
        routeNames: string[];
      }
    >();
    const staffMap = new Map<
      string,
      {
        id: string;
        name: string;
        role: string;
        phone: string;
        busRegNo: string | null;
        routeName: string;
      }
    >();

    const routes = school.routes.map((r) => {
      if (r.bus && !r.bus.deletedAt) {
        const existingBus = busMap.get(r.bus.id);
        if (existingBus) {
          existingBus.routeNames.push(r.name);
        } else {
          busMap.set(r.bus.id, {
            id: r.bus.id,
            regNo: r.bus.regNo,
            model: r.bus.model,
            capacity: r.bus.capacity,
            status: r.bus.status,
            odometerKm: r.bus.odometerKm,
            routeNames: [r.name],
          });
        }
      }

      const assignedStaff = r.assignments
        .filter((a) => a.user.isActive && !a.user.deletedAt)
        .map((a) => {
          staffMap.set(a.user.id, {
            id: a.user.id,
            name: a.user.name,
            role: a.user.role,
            phone: a.user.phone,
            busRegNo: r.bus?.regNo ?? null,
            routeName: r.name,
          });
          return {
            id: a.user.id,
            name: a.user.name,
            role: a.user.role,
            phone: a.user.phone,
          };
        });

      return {
        id: r.id,
        name: r.name,
        pickupTime: r.pickupTime,
        dropTime: r.dropTime,
        bus: r.bus ? { id: r.bus.id, regNo: r.bus.regNo, status: r.bus.status } : null,
        staff: assignedStaff,
      };
    });

    return {
      school: {
        id: school.id,
        name: school.name,
        branchId: school.branchId,
        branchName: school.branch.name,
        city: school.branch.city,
        contactPerson: school.contactPerson,
        phone: school.phone,
        address: school.address,
      },
      geofences: school.geofences,
      routes,
      buses: Array.from(busMap.values()),
      staff: Array.from(staffMap.values()),
    };
  }
}
