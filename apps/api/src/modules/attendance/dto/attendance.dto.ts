import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AttendanceDayStatus, VerificationStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class PunchAttendanceDto {
  @ApiProperty({ example: 18.5204 })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number;

  @ApiProperty({ example: 73.8567 })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng!: number;

  @ApiProperty({ example: 18.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  accuracy!: number;

  @ApiProperty({ example: false })
  @Transform(({ obj }) => {
    const raw = (obj as Record<string, unknown>)?.mock_flag;
    if (raw === true || raw === 'true') return true;
    if (raw === false || raw === 'false') return false;
    return raw;
  })
  @IsBoolean()
  mock_flag!: boolean;

  @ApiProperty({ example: 'pwa-android-001' })
  @IsString()
  @MinLength(1)
  device_id!: string;

  @ApiProperty({ example: 'idem-checkin-20261211-u1' })
  @IsString()
  @MinLength(4)
  idem_key!: string;
}

export class VerifyAttendanceDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional({ example: 'Selfie unclear or outside gate' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class BulkVerifyAttendanceDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  ids!: string[];

  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ManualAttendanceDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty({ example: '2026-12-11' })
  @IsDateString()
  date!: string;

  @ApiProperty({ enum: AttendanceDayStatus, example: AttendanceDayStatus.PRESENT })
  @IsEnum(AttendanceDayStatus)
  dayStatus!: AttendanceDayStatus;

  @ApiProperty({ example: 'Driver phone battery died; verified by depot supervisor' })
  @IsString()
  @MinLength(10)
  reason!: string;

  @ApiPropertyOptional({ example: '06:30' })
  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/, { message: 'checkInTimeIst must be HH:mm' })
  checkInTimeIst?: string;

  @ApiPropertyOptional({ example: '14:30' })
  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/, { message: 'checkOutTimeIst must be HH:mm' })
  checkOutTimeIst?: string;
}

export class ListAttendanceQueryDto {
  @ApiPropertyOptional({ example: '2026-12-11' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date?: string;

  @ApiPropertyOptional({ enum: VerificationStatus })
  @IsOptional()
  @IsEnum(VerificationStatus)
  status?: VerificationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class MyAttendanceQueryDto {
  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}$/, { message: 'month must be YYYY-MM' })
  month?: string;
}
