import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser } from '../../common/types/auth-user.type';
import {
  AssignUserGeofencesDto,
  CreateGeofenceDto,
  UpdateGeofenceDto,
} from './dto/geofences.dto';
import { GeofencesService } from './geofences.service';

@ApiTags('Geofences')
@ApiBearerAuth()
@Controller()
export class GeofencesController {
  constructor(private readonly geofencesService: GeofencesService) {}

  @Get('geofences')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'List branch-scoped geofences' })
  @ApiQuery({ name: 'branchId', required: false })
  list(@CurrentUser() actor: AuthUser, @Query('branchId') branchId?: string) {
    return this.geofencesService.list(actor, branchId);
  }

  @Get('geofences/my')
  @ApiOperation({ summary: 'Get active geofences assigned to current user' })
  listMy(@CurrentUser() actor: AuthUser) {
    return this.geofencesService.listMyGeofences(actor.id);
  }

  @Post('geofences')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN')
  @ApiOperation({ summary: 'Create a geofence' })
  create(
    @CurrentUser() actor: AuthUser,
    @Body() dto: CreateGeofenceDto,
    @Req() req: Request,
  ) {
    return this.geofencesService.create(actor, dto, req.ip);
  }

  @Patch('geofences/:id')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN')
  @ApiOperation({ summary: 'Update geofence coordinates, radius, or status' })
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateGeofenceDto,
    @Req() req: Request,
  ) {
    return this.geofencesService.update(actor, id, dto, req.ip);
  }

  @Delete('geofences/:id')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN')
  @ApiOperation({ summary: 'Deactivate a geofence' })
  deactivate(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.geofencesService.deactivate(actor, id, req.ip);
  }

  @Post('users/:id/geofences')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN')
  @ApiOperation({ summary: 'Assign allowed geofences to a staff user' })
  assignUserGeofences(
    @CurrentUser() actor: AuthUser,
    @Param('id') userId: string,
    @Body() dto: AssignUserGeofencesDto,
    @Req() req: Request,
  ) {
    return this.geofencesService.assignUserGeofences(actor, userId, dto, req.ip);
  }
}
