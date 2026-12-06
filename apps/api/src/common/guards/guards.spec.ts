import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BranchScopeGuard } from './branch-scope.guard';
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

describe('Global Guards (M0)', () => {
  it('JwtAuthGuard allows @Public routes and rejects missing Bearer header', () => {
    const publicCase = createMockContext({}, true);
    expect(new JwtAuthGuard(publicCase.reflector).canActivate(publicCase.ctx)).toBe(true);

    const privateCase = createMockContext({ headers: {} }, false);
    expect(() => new JwtAuthGuard(privateCase.reflector).canActivate(privateCase.ctx)).toThrow(
      UnauthorizedException,
    );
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
});
