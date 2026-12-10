import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, Length, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'owner@sameertravels.in' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Sameer@123' })
  @IsString()
  @MinLength(1)
  password!: string;
}

export class OtpRequestDto {
  @ApiProperty({ example: '+919811001000' })
  @IsString()
  @MinLength(8)
  phone!: string;
}

export class OtpVerifyDto {
  @ApiProperty({ example: '+919811001000' })
  @IsString()
  @MinLength(8)
  phone!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  otp!: string;

  @ApiPropertyOptional({ example: 'pwa-android-001' })
  @IsOptional()
  @IsString()
  deviceId?: string;

  @ApiPropertyOptional({ example: 'Chrome Android PWA' })
  @IsOptional()
  @IsString()
  deviceModel?: string;
}

export class DemoLoginDto {
  @ApiProperty({ enum: ['MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR', 'DRIVER'] })
  @IsIn(['MAIN_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR', 'DRIVER'])
  role!: 'MAIN_ADMIN' | 'BRANCH_ADMIN' | 'SUPERVISOR' | 'DRIVER';

  @ApiPropertyOptional({ example: 'pwa-demo-device-01' })
  @IsOptional()
  @IsString()
  deviceId?: string;

  @ApiPropertyOptional({ example: 'Browser Demo' })
  @IsOptional()
  @IsString()
  deviceModel?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(10)
  refreshToken!: string;
}

export class LogoutDto {
  @ApiProperty()
  @IsString()
  @MinLength(10)
  refreshToken!: string;
}
