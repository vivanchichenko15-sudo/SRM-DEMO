import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CurrencyModule } from '../common/currency/currency.module';
import { ProcurementController } from './procurement.controller';
import { ProcurementService } from './procurement.service';
import { CoverageModule } from '../coverage/coverage.module';
import { DocumentVersionsService } from '../common/document-versions.service';
import { ProcurementSettingsService } from '../common/procurement-settings.service';

@Module({
  imports: [PrismaModule, CurrencyModule, CoverageModule],
  controllers: [ProcurementController],
  providers: [ProcurementService, DocumentVersionsService, ProcurementSettingsService],
  exports: [ProcurementService],
})
export class ProcurementModule {}
