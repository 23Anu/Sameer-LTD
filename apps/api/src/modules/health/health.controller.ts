import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { formatIstTimestamp } from '../../common/utils/date.util';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Service health check (PostgreSQL connectivity)' })
  @ApiResponse({ status: 200, description: 'Health status returned' })
  async check() {
    const dbUp = await this.prisma.ping();
    const now = new Date();

    return {
      status: dbUp ? 'ok' : 'degraded',
      service: 'stfms-api',
      demoMode: this.configService.get<boolean>('DEMO_MODE', true),
      timezone: this.configService.get<string>('APP_TIMEZONE', 'Asia/Kolkata'),
      timestampUtc: now.toISOString(),
      timestampIst: formatIstTimestamp(now),
      checks: {
        database: dbUp ? 'up' : 'down',
      },
    };
  }
}
