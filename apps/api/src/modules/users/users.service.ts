import { Injectable, NotFoundException } from '@nestjs/common';
import { DeviceStatus, Prisma } from '@prisma/client';
import { assertBranchAccess } from '../../common/guards/branch-scope.guard';
import { AuthUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ListUsersQueryDto } from './dto/list-users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(actor: AuthUser, query: ListUsersQueryDto) {
    if (query.branchId) {
      assertBranchAccess(actor, query.branchId);
    }

    const effectiveBranchId =
      actor.role === 'MAIN_ADMIN' ? (query.branchId ?? undefined) : actor.branchId;

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      branchId: effectiveBranchId,
      role: query.role,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: [{ role: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          branchId: true,
          role: true,
          name: true,
          phone: true,
          email: true,
          isActive: true,
          joinedOn: true,
          supervisorId: true,
          branch: { select: { id: true, name: true } },
          devices: { select: { id: true, deviceId: true, model: true, status: true } },
          assignments: {
            where: { effectiveTo: null },
            take: 1,
            select: {
              bus: { select: { id: true, regNo: true } },
              route: { select: { id: true, name: true } },
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async findOne(actor: AuthUser, id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        branchId: true,
        role: true,
        name: true,
        phone: true,
        email: true,
        isActive: true,
        joinedOn: true,
        supervisorId: true,
        branch: { select: { id: true, name: true, city: true } },
        staffProfile: true,
        devices: true,
        staffGeofences: { include: { geofence: true } },
        assignments: {
          where: { effectiveTo: null },
          include: { bus: true, route: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    assertBranchAccess(actor, user.branchId);
    return user;
  }

  async approveDevices(actor: AuthUser, userId: string, ip?: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, branchId: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    assertBranchAccess(actor, user.branchId);

    const updated = await this.prisma.device.updateMany({
      where: { userId, status: DeviceStatus.PENDING },
      data: { status: DeviceStatus.ACTIVE },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'DEVICE_APPROVE',
      entity: 'users',
      entityId: userId,
      after: { approvedCount: updated.count },
      ip: ip ?? null,
    });

    return { userId, approvedCount: updated.count };
  }
}
