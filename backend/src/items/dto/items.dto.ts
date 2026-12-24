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

export const ITEM_TYPES = ['detail', 'standard', 'purchased', 'assembly'] as const;
export const ITEM_STATUSES = ['approved', 'recommended'] as const;

export class CreateItemDto {
  @IsUUID()
  subnodeId: string;

  @IsString()
  @Length(1, 100)
  decimalNumber: string;

  @IsString()
  @Length(1, 500)
  name: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  revision?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  material?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  finish?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityPerInstance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantityPerNode?: number;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  itemType?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  status?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  revisionApplicability?: string;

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
  @IsString()
  @Length(1, 1000)
  link?: string;

  @IsOptional()
  @IsString()
  @Length(1, 2000)
  comment?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateItemDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  decimalNumber?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  revision?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  material?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  finish?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityPerInstance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantityPerNode?: number | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  itemType?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  status?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  revisionApplicability?: string | null;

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
  @IsString()
  @Length(1, 1000)
  link?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 2000)
  comment?: string | null;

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