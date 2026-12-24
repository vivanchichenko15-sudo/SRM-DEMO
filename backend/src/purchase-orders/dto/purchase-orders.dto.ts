import { Transform } from 'class-transformer';
import { Type } from 'class-transformer';
import {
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

export const PROCUREMENT_STATUSES = [
  'initiative',
  'preparation',
  'quotation_request',
  'approval',
  'paused',
  'launched',
  'in_production',
  'in_delivery',
  'arrived',
  'in_stock',
  'cancelled',
] as const;

export const PAYMENT_STATUSES = ['not_paid', 'planned', 'processing', 'partially_paid', 'paid'] as const;
export const EXTERNAL_CS_STATUSES = [
  'not_started',
  '01_initiation',
  '02_preparation',
  '03_procedure',
  '04_contract',
  '05_acceptance',
  '06_payment',
  '07_closed',
] as const;
export const CONTRACT_STATUSES = ['not_started', 'preparing', 'signed', 'registered_eis'] as const;
export const PRODUCTION_STATUSES = ['not_started', 'planned', 'in_production', 'produced'] as const;
export const LOGISTICS_STATUSES = [
  'awaiting_shipment',
  'shipped',
  'received_by_agent',
  'in_transit',
  'arrived_office',
  'transferred',
] as const;
export const ACCEPTANCE_STATUSES = [
  'not_arrived',
  'arrived',
  'reconciliation',
  'accepted',
  'discrepancy',
  'rework',
  'repeated_acceptance',
] as const;

export class PurchaseOrderItemDto {
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsOptional()
  @IsUUID()
  partListLineId?: string;

  @IsOptional()
  @IsString()
  decimalNumber?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  revision?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @IsInt()
  @Min(1)
  quantityOrdered: number;
}

export class CreatePurchaseOrderDto {
  @IsOptional()
  @IsUUID()
  waveId?: string;

  @IsOptional()
  @IsUUID()
  quotationId?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsUUID()
  partListId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalAmount?: number;

  @IsOptional()
  @IsString()
  @Length(1, 10)
  currency?: string;

  @IsString()
  @Length(1, 100)
  orderNumber: string;

  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  
  orderDate: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalItems?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  receivedItems?: number;

  @IsOptional()
  @IsIn(PROCUREMENT_STATUSES)
  procurementStatus?: string;

  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  paymentStatus?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  planDeliveryDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  factDeliveryDate?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  trackingNumber?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  procurementId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  procedureNumber?: string;

  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  deliveryTerm?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  customer?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  team?: string | null;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID()
  decisionId?: string;

  @IsOptional()
  @IsIn(EXTERNAL_CS_STATUSES)
  externalCsStatus?: string;

  @IsOptional()
  @IsIn(CONTRACT_STATUSES)
  contractStatus?: string;

  @IsOptional()
  @IsIn(PRODUCTION_STATUSES)
  productionStatus?: string;

  @IsOptional()
  @IsIn(LOGISTICS_STATUSES)
  logisticsStatus?: string;

  @IsOptional()
  @IsIn(ACCEPTANCE_STATUSES)
  acceptanceStatus?: string;

  @IsOptional()
  @IsBoolean()
  isClosed?: boolean;

  @IsOptional()
  @IsString()
  pauseReason?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  initiationDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  plannedContractDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  resultsDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  protocolDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  eisProtocolDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  eisContractDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  contractDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  productionStartDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  productionEndDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  paymentDueDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  paymentDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  acceptanceDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  eventDate?: string;

  @IsOptional()
  @IsString()
  documentId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderItemDto)
  items?: PurchaseOrderItemDto[];
}

export class UpdatePurchaseOrderDto {
  @IsOptional()
  @IsUUID()
  waveId?: string;

  @IsOptional()
  @IsUUID()
  quotationId?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsUUID()
  partListId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalAmount?: number;

  @IsOptional()
  @IsBoolean()
  quotationTotalDismissed?: boolean;

  @IsOptional()
  @IsString()
  @Length(1, 10)
  currency?: string;

  @IsOptional()
  @IsString()
  statusComment?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  orderNumber?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  orderDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalItems?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  receivedItems?: number;

  @IsOptional()
  @IsIn(PROCUREMENT_STATUSES)
  procurementStatus?: string;

  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  paymentStatus?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  planDeliveryDate?: string;

  @IsOptional()
  @IsDateString()
  @Transform(({ value }) => (typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value))
  factDeliveryDate?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  trackingNumber?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  procurementId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  procedureNumber?: string;

  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  deliveryTerm?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  customer?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 300)
  team?: string | null;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  decisionId?: string;

  @IsOptional()
  externalCsStatus?: string;

  @IsOptional()
  contractStatus?: string;

  @IsOptional()
  productionStatus?: string;

  @IsOptional()
  logisticsStatus?: string;

  @IsOptional()
  acceptanceStatus?: string;

  @IsOptional()
  isClosed?: boolean;

  @IsOptional()
  closedAt?: string;

  @IsOptional()
  pauseReason?: string;

  @IsOptional()
  initiationDate?: string;

  @IsOptional()
  plannedContractDate?: string;

  @IsOptional()
  resultsDate?: string;

  @IsOptional()
  protocolDate?: string;

  @IsOptional()
  eisProtocolDate?: string;

  @IsOptional()
  eisContractDate?: string;

  @IsOptional()
  contractDate?: string;

  @IsOptional()
  productionStartDate?: string;

  @IsOptional()
  productionEndDate?: string;

  @IsOptional()
  paymentDueDate?: string;

  @IsOptional()
  paymentDate?: string;

  @IsOptional()
  acceptanceDate?: string;

  @IsOptional()
  eventDate?: string;

  @IsOptional()
  documentId?: string;
}

export class TableColumnVisibilityDto {
  @IsString()
  key: string;

  @IsBoolean()
  visible: boolean;
}

export class UpdateTableColumnsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TableColumnVisibilityDto)
  columns: TableColumnVisibilityDto[];
}