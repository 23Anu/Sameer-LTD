import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DeviceStatus, User, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DemoLoginDto, LoginDto, OtpRequestDto, OtpVerifyDto } from './dto/auth.dto';

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    branchId: string;
    role: UserRole;
    name: string;
    phone: string;
    email: string | null;
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  async loginWithPassword(dto: LoginDto, ip?: string): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });

    if (!user || !user.isActive || user.deletedAt || !user.passwordHash) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }

    const valid = await argon2.verify(user.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }

    const response = await this.issueTokenPair(user);
    await this.auditService.log({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      entity: 'users',
      entityId: user.id,
      ip: ip ?? null,
    });
    return response;
  }

  async requestDemoOtp(dto: OtpRequestDto): Promise<{ message: string; demoMode: boolean }> {
    this.ensureDemoMode();
    const masked = dto.phone.length > 4 ? `***${dto.phone.slice(-4)}` : '***';
    this.logger.log(`Demo OTP requested for ${masked}`);
    return {
      message: 'Demo OTP ready',
      demoMode: true,
    };
  }

  async verifyDemoOtp(dto: OtpVerifyDto, ip?: string): Promise<AuthResponse> {
    this.ensureDemoMode();

    const user = await this.prisma.user.findUnique({
      where: { phone: dto.phone.trim() },
    });

    // Return identical error for unknown phone, inactive user, or wrong OTP
    if (!user || !user.isActive || user.deletedAt || dto.otp !== '123456') {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid mobile number or OTP',
      });
    }

    await this.recordDeviceDemoNonBlocking(user.id, dto.deviceId, dto.deviceModel);
    const response = await this.issueTokenPair(user, dto.deviceId);
    await this.auditService.log({
      actorId: user.id,
      action: 'AUTH_OTP_LOGIN',
      entity: 'users',
      entityId: user.id,
      after: dto.deviceId ? { deviceId: dto.deviceId } : null,
      ip: ip ?? null,
    });
    return response;
  }

  async demoQuickLogin(dto: DemoLoginDto, ip?: string): Promise<AuthResponse> {
    this.ensureDemoMode();

    const user = await this.prisma.user.findFirst({
      where: {
        role: dto.role,
        isActive: true,
        deletedAt: null,
      },
      orderBy: { createdAt: 'asc' },
    });

    if (!user) {
      throw new NotFoundException({
        code: 'DEMO_USER_NOT_FOUND',
        message: `No active user found for role ${dto.role}`,
      });
    }

    await this.recordDeviceDemoNonBlocking(user.id, dto.deviceId, dto.deviceModel);
    const response = await this.issueTokenPair(user, dto.deviceId);
    await this.auditService.log({
      actorId: user.id,
      action: 'AUTH_DEMO_LOGIN',
      entity: 'users',
      entityId: user.id,
      after: { role: dto.role, deviceId: dto.deviceId ?? null },
      ip: ip ?? null,
    });
    return response;
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    const tokenHash = this.hashToken(refreshToken);
    const existing = await this.prisma.refreshToken.findFirst({
      where: { tokenHash },
      include: { user: true },
    });

    const now = new Date();
    if (
      !existing ||
      existing.revokedAt !== null ||
      existing.expiresAt <= now ||
      !existing.user.isActive ||
      existing.user.deletedAt !== null
    ) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Invalid or expired refresh token',
      });
    }

    const newRawRefresh = this.generateRefreshToken();
    const newHash = this.hashToken(newRawRefresh);
    const newExpiresAt = this.computeRefreshExpiry(now);

    await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (revoked.count === 0) {
        throw new UnauthorizedException({
          code: 'INVALID_REFRESH_TOKEN',
          message: 'Invalid or expired refresh token',
        });
      }
      await tx.refreshToken.create({
        data: {
          userId: existing.userId,
          tokenHash: newHash,
          expiresAt: newExpiresAt,
        },
      });
    });

    const accessToken = await this.signAccessToken(existing.user);
    return {
      accessToken,
      refreshToken: newRawRefresh,
      user: this.sanitizeUser(existing.user),
    };
  }

  async logout(refreshToken: string): Promise<{ success: true }> {
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        branch: true,
        staffProfile: true,
        staffGeofences: { include: { geofence: true } },
        assignments: {
          where: { effectiveTo: null },
          include: { bus: true, route: true },
          take: 1,
        },
        userShifts: {
          where: { effectiveTo: null },
          include: { shift: true },
          take: 1,
        },
      },
    });

    if (!user || !user.isActive || user.deletedAt) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'User account is inactive or missing',
      });
    }

    return {
      id: user.id,
      branchId: user.branchId,
      branchName: user.branch.name,
      role: user.role,
      name: user.name,
      phone: user.phone,
      email: user.email,
      geofences: user.staffGeofences.map((sg) => sg.geofence),
      currentAssignment: user.assignments[0] ?? null,
      currentShift: user.userShifts[0]?.shift ?? null,
    };
  }

  private ensureDemoMode(): void {
    const demoMode = this.configService.get<boolean>('DEMO_MODE', false);
    if (!demoMode) {
      throw new ForbiddenException({
        code: 'DEMO_MODE_DISABLED',
        message: 'Demo login is impossible when DEMO_MODE=false',
      });
    }
  }

  private async recordDeviceDemoNonBlocking(
    userId: string,
    deviceId?: string,
    deviceModel?: string,
  ): Promise<void> {
    if (!deviceId) {
      return;
    }
    this.logger.log(`Device login recorded for user=${userId} deviceId=${deviceId}`);
    await this.prisma.device.upsert({
      where: { userId_deviceId: { userId, deviceId } },
      update: { model: deviceModel ?? undefined },
      create: {
        userId,
        deviceId,
        model: deviceModel ?? null,
        status: DeviceStatus.ACTIVE,
      },
    });
  }

  private async issueTokenPair(user: User, deviceId?: string): Promise<AuthResponse> {
    const accessToken = await this.signAccessToken(user, deviceId);
    const refreshToken = this.generateRefreshToken();
    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = this.computeRefreshExpiry(new Date());

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      user: this.sanitizeUser(user),
    };
  }

  private signAccessToken(user: User, deviceId?: string): Promise<string> {
    const ttl = this.configService.get<string>('JWT_ACCESS_TTL', '15m');
    const expiresIn = this.parseTtlSeconds(ttl, 15 * 60);
    return this.jwtService.signAsync(
      {
        sub: user.id,
        branchId: user.branchId,
        role: user.role,
        name: user.name,
        deviceId,
      },
      {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn,
      },
    );
  }

  private generateRefreshToken(): string {
    return crypto.randomBytes(48).toString('base64url');
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private computeRefreshExpiry(now: Date): Date {
    const ttl = this.configService.get<string>('JWT_REFRESH_TTL', '7d');
    const seconds = this.parseTtlSeconds(ttl, 7 * 24 * 60 * 60);
    return new Date(now.getTime() + seconds * 1000);
  }

  private parseTtlSeconds(ttl: string, fallbackSeconds: number): number {
    const match = /^(\d+)([smhd])$/.exec(ttl.trim());
    if (!match) {
      const numeric = Number(ttl);
      return Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : fallbackSeconds;
    }
    const value = Number(match[1]);
    const unit = match[2];
    const mult = unit === 's' ? 1 : unit === 'm' ? 60 : unit === 'h' ? 3600 : 86400;
    return value * mult;
  }

  private sanitizeUser(user: User) {
    return {
      id: user.id,
      branchId: user.branchId,
      role: user.role,
      name: user.name,
      phone: user.phone,
      email: user.email,
    };
  }
}
