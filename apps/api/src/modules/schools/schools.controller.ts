import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser } from '../../common/types/auth-user.type';
import { SchoolsService } from './schools.service';

@ApiTags('Schools')
@ApiBearerAuth()
@Controller('schools')
export class SchoolsController {
  constructor(private readonly schoolsService: SchoolsService) {}

  @Get()
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'List branch-scoped schools with bus and staff counts' })
  @ApiQuery({ name: 'branchId', required: false })
  list(@CurrentUser() actor: AuthUser, @Query('branchId') branchId?: string) {
    return this.schoolsService.list(actor, branchId);
  }

  @Get(':id/overview')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'Get school overview with routes, buses, and staff (no fee data)' })
  getOverview(@CurrentUser() actor: AuthUser, @Param('id') id: string) {
    return this.schoolsService.getOverview(actor, id);
  }
}
