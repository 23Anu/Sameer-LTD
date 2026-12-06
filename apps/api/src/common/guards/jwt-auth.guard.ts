import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthUser } from '../types/auth-user.type';

/**
 * Global authentication guard skeleton (M0).
 * Full JWT signature verification and user hydration will be wired in M1.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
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
      headers?: Record<string, string | string[] | undefined>;
      user?: AuthUser;
    }>();

    // Allow already-populated user (e.g. unit tests) or require Bearer token
    if (request.user) {
      return true;
    }

    const authHeader = request.headers?.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Missing or invalid authorization token',
      });
    }

    // Token verification is implemented in M1 AuthModule
    throw new UnauthorizedException({
      code: 'AUTH_NOT_INITIALIZED',
      message: 'JWT verification will be enabled in M1',
    });
  }
}
