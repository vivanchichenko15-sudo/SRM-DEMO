import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Min,
} from 'class-validator';

export class CreateNodeDto {
  @IsUUID()
  modelId: string;

  @IsString()
  @Length(1, 200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  code?: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  revision?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  itemType?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  material?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  finish?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  revisionStatus?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  revisionApplicability?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  unitMass?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  assemblyMass?: number | null;

  @IsOptional()
  @IsBoolean()
  isComposite?: boolean | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  overallLength?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  overallWidth?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  overallHeight?: number | null;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  lastModifiedAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  level?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateNodeDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  code?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  revision?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  itemType?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  material?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  finish?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  revisionStatus?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  revisionApplicability?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  unitMass?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  assemblyMass?: number | null;

  @IsOptional()
  @IsBoolean()
  isComposite?: boolean | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  overallLength?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  overallWidth?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  overallHeight?: number | null;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  lastModifiedAt?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  level?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number | null;
}