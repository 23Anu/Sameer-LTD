import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports ok when database is up without requiring Redis', async () => {
    const prisma = { ping: jest.fn().mockResolvedValue(true) } as unknown as PrismaService;
    const config = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key === 'APP_TIMEZONE') return 'Asia/Kolkata';
        if (key === 'DEMO_MODE') return true;
        return fallback;
      }),
    } as unknown as ConfigService;

    const controller = new HealthController(prisma, config);
    const result = await controller.check();

    expect(result.status).toBe('ok');
    expect(result.checks).toEqual({ database: 'up' });
    expect(result.timezone).toBe('Asia/Kolkata');
    expect(result.demoMode).toBe(true);
  });

  it('reports degraded when database is down', async () => {
    const prisma = { ping: jest.fn().mockResolvedValue(false) } as unknown as PrismaService;
    const config = {
      get: jest.fn((_key: string, fallback?: unknown) => fallback),
    } as unknown as ConfigService;

    const controller = new HealthController(prisma, config);
    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.checks).toEqual({ database: 'down' });
  });
});
