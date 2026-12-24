import { Transform } from 'class-transformer';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Min,
  ValidateNested,
} from 'class-validator';

export const QUOTATION_STATUSES = ['requested', 'received', 'negotiating', 'accepted', 'rejected'] as const;

export class QuotationItemDto {
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsOptional()
  @IsUUID()
  partListLineId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  decimalNumber?: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  revision?: string;

  @IsString()
  @Length(1, 500)
  name: string;

  @IsOptional()
  @IsString()
  process?: string;

  @IsOptional()
  @IsString()
  material?: string;

  @IsOptional()
  @IsString()
  finish?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitCost?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  extendedTotal?: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CreateQuotationDto {
  @IsUUID()
  supplierId: string;

  @IsOptional()
  @IsUUID()
  waveId?: string;

  @IsOptional()
  @IsUUID()
  partListId?: string;

  @IsOptional()
  @IsUUID()
  quoteRequestId?: string;

  @IsString()
  @Length(1, 100)
  quotationNumber: string;

  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  
  quotationDate: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  validUntil?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalAmount?: number;

  @IsOptional()
  @IsString()
  @Length(1, 10)
  currency?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  deliveryDays?: number;

  @IsOptional()
  @IsIn(QUOTATION_STATUSES)
  status?: string;

  @IsOptional()
  @IsIn(['collegial', 'personal'])
  decisionType?: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  procurementMethod?: string;

  @IsOptional()
  @IsString()
  filePath?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuotationItemDto)
  items?: QuotationItemDto[];
}

export class UpdateQuotationDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsUUID()
  waveId?: string;

  @IsOptional()
  @IsUUID()
  partListId?: string;

  @IsOptional()
  @IsUUID()
  quoteRequestId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  quotationNumber?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  quotationDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  validUntil?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalAmount?: number;

  @IsOptional()
  @IsString()
  @Length(1, 10)
  currency?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  deliveryDays?: number;

  @IsOptional()
  @IsIn(QUOTATION_STATUSES)
  status?: string;

  @IsOptional()
  @IsIn(['collegial', 'personal'])
  decisionType?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  procurementMethod?: string | null;

  @IsOptional()
  @IsString()
  filePath?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuotationItemDto)
  items?: QuotationItemDto[];
}