import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser } from '../../common/types/auth-user.type';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN')
  @ApiOperation({ summary: 'Get branch-scoped dashboard KPIs, schools, and document alerts' })
  @ApiQuery({ name: 'branchId', required: false })
  getSummary(@CurrentUser() actor: AuthUser, @Query('branchId') branchId?: string) {
    return this.dashboardService.getSummary(actor, branchId);
  }
}
