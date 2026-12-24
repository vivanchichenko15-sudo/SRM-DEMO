import { Transform, Type } from 'class-transformer';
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

export const BATCH_STATUSES = ['not_shipped', 'in_transit', 'received', 'partial'] as const;
export const BATCH_ITEM_STATUSES = ['pending', 'received', 'partial', 'missing', 'defective'] as const;

export class CreateDeliveryBatchDto {
  @IsUUID()
  purchaseOrderId: string;

  @IsOptional()
  @IsUUID()
  deliveryId?: string;

  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsInt()
  @Min(1)
  batchNumber: number;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  batchDate?: string;

  @IsOptional()
  @IsIn(BATCH_STATUSES)
  status?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  trackingNumber?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null || value === '' ? null : Number(value)))
  @IsNumber()
  @Min(0)
  manualWeight?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalItems?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateDeliveryBatchDto {
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  batchDate?: string;

  @IsOptional()
  @IsIn(BATCH_STATUSES)
  status?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  trackingNumber?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null || value === '' ? null : Number(value)))
  @IsNumber()
  @Min(0)
  manualWeight?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalItems?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  receivedItems?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AddBatchItemDto {
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsOptional()
  @IsUUID()
  purchaseOrderItemId?: string;

  @IsOptional()
  @IsString()
  decimalNumber?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsInt()
  @Min(1)
  quantityExpected: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  quantityReceived?: number;

  @IsOptional()
  @IsIn(BATCH_ITEM_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  receivedDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateBatchItemDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  quantityExpected?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  quantityReceived?: number;

  @IsOptional()
  @IsIn(BATCH_ITEM_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  receivedDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateDeliveryDto {
  @IsUUID()
  purchaseOrderId: string;

  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateDeliveryDto {
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class SplitBatchItemDto {
  @IsUUID()
  batchItemId: string;

  @IsInt()
  @Min(1)
  quantity: number;
}

export class SplitDeliveryBatchDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SplitBatchItemDto)
  items: SplitBatchItemDto[];
}

export class AddBatchOrderItemDto {
  @IsUUID()
  purchaseOrderItemId: string;

  @IsInt()
  @Min(1)
  quantityExpected: number;
}

export class AddBatchOrderItemsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddBatchOrderItemDto)
  items: AddBatchOrderItemDto[];
}