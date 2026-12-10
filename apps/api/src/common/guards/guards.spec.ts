import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthUser } from '../types/auth-user.type';
import { assertBranchAccess, BranchScopeGuard } from './branch-scope.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

function createMockContext(request: Record<string, unknown>, isPublic = false, roles?: string[]) {
  const reflector = {
    getAllAndOverride: jest.fn((key: string) => {
      if (key === 'isPublic') return isPublic;
      if (key === 'roles') return roles;
      return undefined;
    }),
  } as unknown as Reflector;

  const ctx = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  return { reflector, ctx };
}

describe('Global Guards (D1)', () => {
  const mockJwtService = {
    verifyAsync: jest.fn(),
  } as unknown as JwtService;
  const mockConfigService = {
    get: jest.fn().mockReturnValue('test-jwt-secret'),
  } as unknown as ConfigService;

  it('JwtAuthGuard allows @Public routes and rejects missing Bearer header', async () => {
    const publicCase = createMockContext({}, true);
    await expect(
      new JwtAuthGuard(publicCase.reflector, mockJwtService, mockConfigService).canActivate(
        publicCase.ctx,
      ),
    ).resolves.toBe(true);

    const privateCase = createMockContext({ headers: {} }, false);
    await expect(
      new JwtAuthGuard(privateCase.reflector, mockJwtService, mockConfigService).canActivate(
        privateCase.ctx,
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('JwtAuthGuard verifies Bearer JWT and attaches request.user', async () => {
    (mockJwtService.verifyAsync as jest.Mock).mockResolvedValueOnce({
      sub: 'u1',
      branchId: 'branch-a',
      role: 'SUPERVISOR',
      name: 'Sup A',
    });
    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer valid.jwt.token' },
    };
    const { reflector, ctx } = createMockContext(req, false);

    await expect(
      new JwtAuthGuard(reflector, mockJwtService, mockConfigService).canActivate(ctx),
    ).resolves.toBe(true);
    expect(req.user).toEqual({
      id: 'u1',
      branchId: 'branch-a',
      role: 'SUPERVISOR',
      name: 'Sup A',
      deviceId: undefined,
    });
  });

  it('RolesGuard enforces required roles and rejects unauthorized role', () => {
    const allowed = createMockContext(
      { user: { id: 'u1', branchId: 'b1', role: 'SUPERVISOR', name: 'Sup' } },
      false,
      ['SUPERVISOR', 'BRANCH_ADMIN'],
    );
    expect(new RolesGuard(allowed.reflector).canActivate(allowed.ctx)).toBe(true);

    const denied = createMockContext(
      { user: { id: 'u2', branchId: 'b1', role: 'DRIVER', name: 'Drv' } },
      false,
      ['SUPERVISOR'],
    );
    expect(() => new RolesGuard(denied.reflector).canActivate(denied.ctx)).toThrow(
      ForbiddenException,
    );
  });

  it('BranchScopeGuard fails closed when user is missing on protected routes', () => {
    const unauth = createMockContext({}, false);
    expect(() => new BranchScopeGuard(unauth.reflector).canActivate(unauth.ctx)).toThrow(
      UnauthorizedException,
    );

    const publicRoute = createMockContext({}, true);
    expect(new BranchScopeGuard(publicRoute.reflector).canActivate(publicRoute.ctx)).toBe(true);
  });

  it('BranchScopeGuard blocks cross-branch access for non-MAIN_ADMIN and allows MAIN_ADMIN', () => {
    const supervisorCrossBranch = createMockContext({
      user: { id: 'u1', branchId: 'branch-a', role: 'SUPERVISOR', name: 'Sup A' },
      query: { branchId: 'branch-b' },
    });
    expect(() =>
      new BranchScopeGuard(supervisorCrossBranch.reflector).canActivate(supervisorCrossBranch.ctx),
    ).toThrow(ForbiddenException);

    const mainAdminRequest: Record<string, unknown> = {
      user: { id: 'admin', branchId: 'branch-a', role: 'MAIN_ADMIN', name: 'Owner' },
      query: { branchId: 'branch-b' },
    };
    const mainAdminCase = createMockContext(mainAdminRequest);
    expect(new BranchScopeGuard(mainAdminCase.reflector).canActivate(mainAdminCase.ctx)).toBe(true);
    expect(mainAdminRequest.scopedBranchId).toBe('branch-b');
  });

  it('assertBranchAccess enforces entity-level branch scoping', () => {
    const supA: AuthUser = { id: 'u1', branchId: 'branch-a', role: 'SUPERVISOR', name: 'Sup A' };
    const mainAdmin: AuthUser = {
      id: 'admin',
      branchId: 'branch-a',
      role: 'MAIN_ADMIN',
      name: 'Owner',
    };

    expect(() => assertBranchAccess(supA, 'branch-b')).toThrow(ForbiddenException);
    expect(() => assertBranchAccess(supA, 'branch-a')).not.toThrow();
    expect(() => assertBranchAccess(mainAdmin, 'branch-b')).not.toThrow();
  });
});
