import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, MinLength } from 'class-validator';

export const ROLE_NAMES = [
  'admin',
  'production_head',
  'project_manager',
  'procurement_manager',
  'procurement_specialist',
  'warehouse_head',
  'warehouse_worker',
  'viewer',
] as const;

export class CreateUserDto {
  @IsEmail({}, { message: 'Некорректный формат email' })
  email: string;

  @IsString()
  @MinLength(12, { message: 'Пароль должен содержать минимум 12 символов' })
  password: string;

  @IsString()
  @Length(1, 100)
  firstName: string;

  @IsString()
  @Length(1, 100)
  lastName: string;

  @IsIn(ROLE_NAMES)
  role: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsEmail({}, { message: 'Некорректный формат email' })
  email?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  lastName?: string;

  @IsOptional()
  @IsIn(ROLE_NAMES)
  role?: string;

  @IsOptional()
  @IsBoolean()
  isApproved?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(12, { message: 'Пароль должен содержать минимум 12 символов' })
  newPassword: string;
}