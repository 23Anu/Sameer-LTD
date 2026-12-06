import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthUser } from '../types/auth-user.type';

/**
 * Enforces branch data scoping:
 * - MAIN_ADMIN can access any branch (optionally filtered via query/body branchId).
 * - All other roles are pinned to `user.branchId` and receive 403 FORBIDDEN_BRANCH
 *   if they explicitly request a different branchId.
 */
@Injectable()
export class BranchScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{
      user?: AuthUser;
      query?: Record<string, unknown>;
      body?: Record<string, unknown>;
      params?: Record<string, unknown>;
      scopedBranchId?: string | null;
    }>();

    const user = request.user;
    if (!user) {
      return true;
    }

    if (user.role === 'MAIN_ADMIN') {
      const requested = this.extractRequestedBranchId(request);
      request.scopedBranchId = requested ?? null;
      return true;
    }

    const requested = this.extractRequestedBranchId(request);
    if (requested && requested !== user.branchId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_BRANCH',
        message: 'Access to another branch is forbidden',
      });
    }

    request.scopedBranchId = user.branchId;
    return true;
  }

  private extractRequestedBranchId(request: {
    query?: Record<string, unknown>;
    body?: Record<string, unknown>;
    params?: Record<string, unknown>;
  }): string | undefined {
    const candidate =
      request.query?.branchId ??
      request.query?.branch_id ??
      request.body?.branchId ??
      request.body?.branch_id ??
      request.params?.branchId;

    return typeof candidate === 'string' && candidate.trim().length > 0 ? candidate : undefined;
  }
}
