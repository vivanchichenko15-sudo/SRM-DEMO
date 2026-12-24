import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';

export const NOTIFICATION_PRIORITIES = ['low', 'medium', 'high'] as const;

export class CreateNotificationDto {
  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsString()
  @Length(1, 50)
  type: string;

  @IsOptional()
  @IsIn(NOTIFICATION_PRIORITIES)
  priority?: string;

  @IsString()
  @Length(1, 300)
  title: string;

  @IsString()
  @Length(1, 2000)
  message: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  entityType?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  entityId?: string;
}