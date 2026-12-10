import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { assertBranchAccess } from '../../common/guards/branch-scope.guard';
import { AuthUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AssignUserGeofencesDto,
  CreateGeofenceDto,
  UpdateGeofenceDto,
} from './dto/geofences.dto';

@Injectable()
export class GeofencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(actor: AuthUser, branchId?: string) {
    if (branchId) {
      assertBranchAccess(actor, branchId);
    }
    const effectiveBranchId = actor.role === 'MAIN_ADMIN' ? (branchId ?? undefined) : actor.branchId;

    return this.prisma.geofence.findMany({
      where: {
        branchId: effectiveBranchId,
      },
      include: {
        branch: { select: { id: true, name: true } },
        school: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async listMyGeofences(userId: string) {
    const mappings = await this.prisma.staffGeofence.findMany({
      where: {
        userId,
        geofence: { isActive: true },
      },
      include: { geofence: true },
    });
    return mappings.map((m) => m.geofence);
  }

  async create(actor: AuthUser, dto: CreateGeofenceDto, ip?: string) {
    const targetBranchId = dto.branchId ?? actor.branchId;
    assertBranchAccess(actor, targetBranchId);

    const created = await this.prisma.geofence.create({
      data: {
        branchId: targetBranchId,
        schoolId: dto.schoolId ?? null,
        name: dto.name,
        lat: dto.lat,
        lng: dto.lng,
        radiusM: dto.radiusM,
        isActive: true,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'GEOFENCE_CREATE',
      entity: 'geofences',
      entityId: created.id,
      after: created,
      ip: ip ?? null,
    });

    return created;
  }

  async update(actor: AuthUser, id: string, dto: UpdateGeofenceDto, ip?: string) {
    const existing = await this.prisma.geofence.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'GEOFENCE_NOT_FOUND',
        message: 'Geofence not found',
      });
    }

    assertBranchAccess(actor, existing.branchId);

    const updated = await this.prisma.geofence.update({
      where: { id },
      data: {
        name: dto.name,
        lat: dto.lat,
        lng: dto.lng,
        radiusM: dto.radiusM,
        isActive: dto.isActive,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'GEOFENCE_UPDATE',
      entity: 'geofences',
      entityId: id,
      before: existing,
      after: updated,
      ip: ip ?? null,
    });

    return updated;
  }

  async deactivate(actor: AuthUser, id: string, ip?: string) {
    const existing = await this.prisma.geofence.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'GEOFENCE_NOT_FOUND',
        message: 'Geofence not found',
      });
    }

    assertBranchAccess(actor, existing.branchId);

    const updated = await this.prisma.geofence.update({
      where: { id },
      data: { isActive: false },
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'GEOFENCE_DEACTIVATE',
      entity: 'geofences',
      entityId: id,
      before: existing,
      after: updated,
      ip: ip ?? null,
    });

    return updated;
  }

  async assignUserGeofences(
    actor: AuthUser,
    userId: string,
    dto: AssignUserGeofencesDto,
    ip?: string,
  ) {
    const targetUser = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, branchId: true },
    });
    if (!targetUser) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    assertBranchAccess(actor, targetUser.branchId);

    if (dto.geofenceIds.length > 0) {
      const geofences = await this.prisma.geofence.findMany({
        where: { id: { in: dto.geofenceIds } },
        select: { id: true, branchId: true },
      });
      if (geofences.length !== dto.geofenceIds.length) {
        throw new BadRequestException({
          code: 'INVALID_GEOFENCES',
          message: 'One or more geofenceIds do not exist',
        });
      }
      for (const g of geofences) {
        assertBranchAccess(actor, g.branchId);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.staffGeofence.deleteMany({ where: { userId } });
      if (dto.geofenceIds.length > 0) {
        await tx.staffGeofence.createMany({
          data: dto.geofenceIds.map((geofenceId) => ({ userId, geofenceId })),
        });
      }
    });

    await this.auditService.log({
      actorId: actor.id,
      action: 'USER_GEOFENCES_ASSIGN',
      entity: 'users',
      entityId: userId,
      after: { geofenceIds: dto.geofenceIds },
      ip: ip ?? null,
    });

    return { userId, geofenceIds: dto.geofenceIds };
  }
}
