import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CurrencyModule } from '../common/currency/currency.module';
import { QuotationsService } from './quotations.service';
import { QuotationsController } from './quotations.controller';
import { DocumentVersionsService } from '../common/document-versions.service';

@Module({
  imports: [PrismaModule, CurrencyModule],
  controllers: [QuotationsController],
  providers: [QuotationsService, DocumentVersionsService],
  exports: [QuotationsService],
})
export class QuotationsModule {}
