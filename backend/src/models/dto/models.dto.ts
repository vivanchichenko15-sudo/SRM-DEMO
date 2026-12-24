import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { NUMERIC_CODE_RE } from '../../common/model-structure';

export const MODEL_STATUSES = [
  'planning',
  'in_development',
  'development_completed',
  'assembly',
  'testing',
  'ready',
] as const;

export class CreateModelDto {
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsUUID()
  generationId?: string;

  @IsString()
  @Length(1, 200)
  name: string;

  @IsString()
  @Length(1, 100)
  @Matches(NUMERIC_CODE_RE, { message: 'Код версии должен состоять только из цифр' })
  code: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  deadlineDate?: string;

  @IsOptional()
  @IsIn(MODEL_STATUSES)
  status?: string;
}

export class UpdateModelDto {
  @IsOptional()
  @IsUUID()
  generationId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  @Matches(NUMERIC_CODE_RE, { message: 'Код версии должен состоять только из цифр' })
  code?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(MODEL_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  deadlineDate?: string;
}
