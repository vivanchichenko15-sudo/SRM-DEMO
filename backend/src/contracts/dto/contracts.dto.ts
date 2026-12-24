import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';

export const CONTRACT_WORKFLOW_STATUSES = ['in_progress', 'received', 'signed', 'closed'] as const;

const toDateOrNull = ({ value }: { value: unknown }) => {
  if (value === null || value === undefined) return value;
  if (value === '') return null;
  return typeof value === 'string' && value.length === 10 ? value + 'T00:00:00.000Z' : value;
};

export class CreateContractDto {
  @IsOptional()
  @IsUUID()
  partListId?: string;

  @IsOptional()
  @IsUUID()
  quotationId?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  number?: string;

  @IsOptional()
  @IsDateString()
  @Transform(toDateOrNull)
  receivedAt?: string | null;

  @IsOptional()
  @IsIn([...CONTRACT_WORKFLOW_STATUSES])
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateContractDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  number?: string | null;

  @IsOptional()
  @IsDateString()
  @Transform(toDateOrNull)
  receivedAt?: string | null;

  @IsOptional()
  @IsIn([...CONTRACT_WORKFLOW_STATUSES])
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string | null;
}
