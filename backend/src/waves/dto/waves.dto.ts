import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsUUID, Min } from 'class-validator';

export const WAVE_STATUSES = ['planned', 'in_progress', 'completed'] as const;

export class CreateWaveDto {
  @IsUUID()
  modelId: string;

  @IsInt()
  @Min(1)
  waveNumber: number;

  @IsInt()
  @Min(1)
  instancesCount: number;

  @IsOptional()
  @IsIn(WAVE_STATUSES)
  status?: string;

  @IsOptional()
  @IsBoolean()
  isSupplementary?: boolean;
}

export class UpdateWaveDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  instancesCount?: number;

  @IsOptional()
  @IsIn(WAVE_STATUSES)
  status?: string;

  @IsOptional()
  @IsBoolean()
  isSupplementary?: boolean;
}