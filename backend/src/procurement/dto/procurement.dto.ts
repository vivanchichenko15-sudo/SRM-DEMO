import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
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

export const PART_LIST_STATUSES = ['draft', 'sent', 'quotes', 'ordered', 'paused', 'completed', 'cancelled'] as const;
export const PART_LIST_TYPES = ['details', 'standard', 'purchased', 'assembly', 'mixed', 'other'] as const;
export const DECISION_TYPES = ['collegial', 'personal'] as const;
export const PART_LIST_LINE_SOURCES = ['node', 'subnode', 'item', 'manual'] as const;
export const RFQ_RECIPIENT_STATUSES = ['sent', 'received', 'declined'] as const;
export const RFQ_STATUSES = ['sent', 'completed', 'cancelled'] as const;

const toDate = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value;

export class PartListLineInputDto {
  @IsIn(PART_LIST_LINE_SOURCES)
  sourceType: string;

  @IsOptional()
  @IsString()
  sourceId?: string;

  @IsOptional()
  @IsString()
  sourcePath?: string;

  @IsString()
  @Length(1, 200)
  decimalNumber: string;

  @IsString()
  @Length(1, 500)
  name: string;

  @IsOptional()
  @IsString()
  revision?: string;

  @IsOptional()
  @IsString()
  itemType?: string;

  @IsOptional()
  @IsString()
  material?: string;

  @IsOptional()
  @IsString()
  finish?: string;

  @IsInt()
  @Min(1)
  quantity: number;

  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  specQuantityPerInstance?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  safetyFactor?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  totalQuantity?: number;

  @IsOptional()
  @IsString()
  comment?: string;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class CreatePartListDto {
  @IsUUID()
  projectId: string;

  @IsUUID()
  modelId: string;

  @IsOptional()
  @IsUUID()
  waveId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  number?: string;

  @IsInt()
  @Min(1)
  batchSize: number;

  @IsOptional()
  @IsDateString()
  @Transform(toDate)
  deadline?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsIn(PART_LIST_TYPES)
  typeHint?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartListLineInputDto)
  lines?: PartListLineInputDto[];
}

export class UpdatePartListDto {
  @IsOptional()
  @IsUUID()
  waveId?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  number?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  batchSize?: number;

  @IsOptional()
  @IsIn(PART_LIST_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  @Transform(toDate)
  deadline?: string | null;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsIn(PART_LIST_TYPES)
  typeHint?: string;
}

export class AddPartListLinesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PartListLineInputDto)
  lines: PartListLineInputDto[];
}

export class UpdatePartListLineDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  safetyFactor?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  totalQuantity?: number;

  @IsOptional()
  @IsString()
  comment?: string;

  @IsOptional()
  @IsUUID()
  selectedQuotationId?: string | null;
}

export class SelectQuotationDto {
  @IsUUID()
  quotationId: string;

  @IsOptional()
  @IsBoolean()
  onlyMatched?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  lineIds?: string[];
}

export class CreateQuoteRequestDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  supplierIds: string[];

  @IsOptional()
  @IsDateString()
  @Transform(toDate)
  deadline?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateQuoteRequestDto {
  @IsOptional()
  @IsIn(RFQ_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  @Transform(toDate)
  deadline?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class SaveProcurementDecisionDto {
  @IsUUID()
  selectedQuotationId: string;

  @IsIn(DECISION_TYPES)
  decisionType: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  procurementMethod?: string;

  @IsOptional()
  @IsString()
  basis?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  nmcdAmount?: number;

  @IsOptional()
  @IsString()
  @Length(1, 10)
  currency?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  protocolNumber?: string;

  @IsOptional()
  @IsDateString()
  @Transform(toDate)
  protocolDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(toDate)
  decisionDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  approvedAmount?: number;

  @IsOptional()
  @IsString()
  comment?: string;

  @IsOptional()
  @IsString()
  documentId?: string;
}

export class UpdateRecipientDto {
  @IsIn(RFQ_RECIPIENT_STATUSES)
  status: string;

  @IsOptional()
  @IsDateString()
  @Transform(toDate)
  respondedAt?: string;

  @IsOptional()
  @IsString()
  comment?: string;
}
