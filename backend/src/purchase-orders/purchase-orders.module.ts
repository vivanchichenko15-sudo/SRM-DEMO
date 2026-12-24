import { Module } from '@nestjs/common';
import { PurchaseOrdersService } from './purchase-orders.service';
import { PurchaseOrdersController } from './purchase-orders.controller';
import { DocumentVersionsService } from '../common/document-versions.service';
import { ProcurementSettingsService } from '../common/procurement-settings.service';
import { CurrencyModule } from '../common/currency/currency.module';

@Module({
  imports: [CurrencyModule],
  controllers: [PurchaseOrdersController],
  providers: [PurchaseOrdersService, DocumentVersionsService, ProcurementSettingsService],
  exports: [PurchaseOrdersService],
})
export class PurchaseOrdersModule {}
