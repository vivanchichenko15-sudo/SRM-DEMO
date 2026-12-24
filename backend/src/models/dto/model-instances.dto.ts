import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min, IsUUID } from 'class-validator';

export const INSTANCE_STATUSES_DTO = [
  'planned',
  'in_production',
  'assembled',
  'in_operation',
  'decommissioned',
] as const;

export class CreateInstanceDto {
  @IsOptional()
  @IsString()
  @Length(1, 20)
  @Matches(/^\d+$/, { message: 'Порядковый номер должен состоять только из цифр' })
  code?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  serial?: string;

  @IsOptional()
  @IsIn(INSTANCE_STATUSES_DTO)
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID()
  waveId?: string;
}

export class CreateInstancesBulkDto {
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(1000)
  count: number;
}

export class UpdateInstanceDto {
  @IsOptional()
  @IsString()
  @Length(1, 20)
  @Matches(/^\d+$/, { message: 'Порядковый номер должен состоять только из цифр' })
  code?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  serial?: string | null;

  @IsOptional()
  @IsIn(INSTANCE_STATUSES_DTO)
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsOptional()
  @IsUUID()
  waveId?: string | null;
}
