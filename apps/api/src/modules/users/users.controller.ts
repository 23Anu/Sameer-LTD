import { Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser } from '../../common/types/auth-user.type';
import { ListUsersQueryDto } from './dto/list-users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'List branch-scoped users (paginated)' })
  list(@CurrentUser() actor: AuthUser, @Query() query: ListUsersQueryDto) {
    return this.usersService.list(actor, query);
  }

  @Get(':id')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'Get user details (enforces branch access)' })
  findOne(@CurrentUser() actor: AuthUser, @Param('id') id: string) {
    return this.usersService.findOne(actor, id);
  }

  @Post(':id/device/approve')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN')
  @ApiOperation({ summary: 'Approve pending user devices' })
  approveDevices(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.usersService.approveDevices(actor, id, req.ip);
  }
}
