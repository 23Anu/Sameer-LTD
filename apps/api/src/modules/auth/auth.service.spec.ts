import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from './auth.service';

describe('AuthService (D1)', () => {
  function createAuthService(demoMode = true, prismaOverrides: Record<string, unknown> = {}) {
    const prisma = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
      },
      device: {
        upsert: jest.fn().mockResolvedValue({}),
      },
      refreshToken: {
        create: jest.fn().mockResolvedValue({}),
        findFirst: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
      ...prismaOverrides,
    } as unknown as PrismaService;

    const jwt = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
    } as unknown as JwtService;

    const config = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key === 'DEMO_MODE') return demoMode;
        if (key === 'JWT_SECRET') return 'test-jwt-secret-min-32-chars-value';
        if (key === 'JWT_ACCESS_TTL') return '15m';
        if (key === 'JWT_REFRESH_TTL') return '7d';
        return fallback;
      }),
    } as unknown as ConfigService;

    const audit = { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;

    return {
      service: new AuthService(prisma, jwt, config, audit),
      prisma,
    };
  }

  it('blocks demo OTP and quick demo login when DEMO_MODE=false', async () => {
    const { service } = createAuthService(false);

    await expect(service.requestDemoOtp({ phone: '+919811001000' })).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.verifyDemoOtp({ phone: '+919811001000', otp: '123456' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.demoQuickLogin({ role: 'MAIN_ADMIN' })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('returns identical INVALID_CREDENTIALS error for unknown email and wrong password', async () => {
    const passwordHash = await argon2.hash('Sameer@123');
    const { service, prisma } = createAuthService(true);

    (prisma.user.findUnique as jest.Mock).mockResolvedValueOnce(null);
    let unknownErr: unknown;
    try {
      await service.loginWithPassword({ email: 'nobody@example.com', password: 'abc' });
    } catch (e) {
      unknownErr = e;
    }

    (prisma.user.findUnique as jest.Mock).mockResolvedValueOnce({
      id: 'u1',
      branchId: 'b1',
      role: UserRole.MAIN_ADMIN,
      name: 'Owner',
      phone: '+919000000001',
      email: 'owner@sameertravels.in',
      passwordHash,
      isActive: true,
      deletedAt: null,
    });
    let badPassErr: unknown;
    try {
      await service.loginWithPassword({
        email: 'owner@sameertravels.in',
        password: 'wrong-password',
      });
    } catch (e) {
      badPassErr = e;
    }

    expect(unknownErr).toBeInstanceOf(UnauthorizedException);
    expect(badPassErr).toBeInstanceOf(UnauthorizedException);
    expect((unknownErr as UnauthorizedException).getResponse()).toEqual(
      (badPassErr as UnauthorizedException).getResponse(),
    );
  });

  it('stores hashed refresh tokens, rotates atomically on refresh, and revokes on logout', async () => {
    const { service, prisma } = createAuthService(true);

    const rawToken = 'raw-refresh-token-value';
    const rawHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    (prisma.refreshToken.findFirst as jest.Mock).mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'u1',
      tokenHash: rawHash,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: {
        id: 'u1',
        branchId: 'b1',
        role: UserRole.DRIVER,
        name: 'Driver 1',
        phone: '+919811001000',
        email: null,
        isActive: true,
        deletedAt: null,
      },
    });

    const refreshed = await service.refresh(rawToken);
    expect(refreshed.accessToken).toBe('signed.jwt.token');
    expect(refreshed.refreshToken).not.toBe(rawToken);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rt-1', revokedAt: null },
        data: expect.objectContaining({ revokedAt: expect.any(Date) }),
      }),
    );
    expect(prisma.refreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tokenHash: expect.not.stringContaining(refreshed.refreshToken),
        }),
      }),
    );

    await service.logout(refreshed.refreshToken);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(2);
  });

  it('fails atomic refresh when concurrent call already revoked token (count === 0)', async () => {
    const { service, prisma } = createAuthService(true);
    const rawToken = 'race-token-value';
    const rawHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    (prisma.refreshToken.findFirst as jest.Mock).mockResolvedValueOnce({
      id: 'rt-race',
      userId: 'u1',
      tokenHash: rawHash,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: {
        id: 'u1',
        branchId: 'b1',
        role: UserRole.DRIVER,
        name: 'Driver 1',
        phone: '+919811001000',
        email: null,
        isActive: true,
        deletedAt: null,
      },
    });
    (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValueOnce({ count: 0 });

    await expect(service.refresh(rawToken)).rejects.toThrow(UnauthorizedException);
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('records device_id on staff OTP login without blocking in demo mode', async () => {
    const { service, prisma } = createAuthService(true);
    (prisma.user.findUnique as jest.Mock).mockResolvedValueOnce({
      id: 'drv-1',
      branchId: 'b1',
      role: UserRole.DRIVER,
      name: 'Driver 1',
      phone: '+919811001000',
      email: null,
      isActive: true,
      deletedAt: null,
    });

    const res = await service.verifyDemoOtp({
      phone: '+919811001000',
      otp: '123456',
      deviceId: 'android-pwa-99',
      deviceModel: 'Pixel',
    });

    expect(res.accessToken).toBe('signed.jwt.token');
    expect(prisma.device.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_deviceId: { userId: 'drv-1', deviceId: 'android-pwa-99' } },
      }),
    );
  });
});
