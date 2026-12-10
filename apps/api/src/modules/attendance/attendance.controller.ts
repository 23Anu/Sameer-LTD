import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser } from '../../common/types/auth-user.type';
import { AttendanceService, MAX_SELFIE_BYTES } from './attendance.service';
import {
  BulkVerifyAttendanceDto,
  ListAttendanceQueryDto,
  ManualAttendanceDto,
  MyAttendanceQueryDto,
  PunchAttendanceDto,
  VerifyAttendanceDto,
} from './dto/attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('today')
  @ApiOperation({ summary: 'Get today IST attendance status, geofences, shift, and bus/route' })
  getToday(@CurrentUser() actor: AuthUser) {
    return this.attendanceService.getToday(actor);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get my attendance history for a month (YYYY-MM)' })
  getMyHistory(@CurrentUser() actor: AuthUser, @Query() query: MyAttendanceQueryDto) {
    return this.attendanceService.getMyHistory(actor, query);
  }

  @Post('check-in')
  @Roles('DRIVER', 'CONDUCTOR', 'ATTENDANT', 'SUPERVISOR')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('selfie', { limits: { fileSize: MAX_SELFIE_BYTES } }))
  @ApiOperation({ summary: 'Mark check-in inside geofence with live selfie' })
  checkIn(
    @CurrentUser() actor: AuthUser,
    @Body() dto: PunchAttendanceDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    return this.attendanceService.checkIn(actor, dto, file, req.ip);
  }

  @Post('check-out')
  @Roles('DRIVER', 'CONDUCTOR', 'ATTENDANT', 'SUPERVISOR')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('selfie', { limits: { fileSize: MAX_SELFIE_BYTES } }))
  @ApiOperation({ summary: 'Mark check-out inside geofence with live selfie' })
  checkOut(
    @CurrentUser() actor: AuthUser,
    @Body() dto: PunchAttendanceDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    return this.attendanceService.checkOut(actor, dto, file, req.ip);
  }

  @Get()
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'List branch-scoped attendance records with signed selfie URLs' })
  list(@CurrentUser() actor: AuthUser, @Query() query: ListAttendanceQueryDto) {
    return this.attendanceService.list(actor, query);
  }

  @Post('bulk-verify')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'Bulk approve or reject attendance in one transaction' })
  bulkVerify(
    @CurrentUser() actor: AuthUser,
    @Body() dto: BulkVerifyAttendanceDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.bulkVerify(actor, dto, req.ip);
  }

  @Post('manual')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'Create or update manual attendance with mandatory reason' })
  createManual(
    @CurrentUser() actor: AuthUser,
    @Body() dto: ManualAttendanceDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.createManual(actor, dto, req.ip);
  }

  @Post(':id/verify')
  @Roles('MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR')
  @ApiOperation({ summary: 'Approve or reject a single attendance record' })
  verify(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: VerifyAttendanceDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.verify(actor, id, dto, req.ip);
  }
}
