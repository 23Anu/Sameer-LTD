import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Branches')
@ApiBearerAuth()
@Controller('branches')
export class BranchesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'List branches visible to current user' })
  list(@CurrentUser() actor: AuthUser) {
    return this.prisma.branch.findMany({
      where: actor.role === 'MAIN_ADMIN' ? undefined : { id: actor.branchId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, city: true, address: true },
    });
  }
}
