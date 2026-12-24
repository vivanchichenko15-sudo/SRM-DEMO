import { Module } from '@nestjs/common';
import { DeliveryBatchesService } from './delivery-batches.service';
import { DeliveryBatchesController } from './delivery-batches.controller';
import { DeliveriesController } from './deliveries.controller';
import { AgentBatchesModule } from '../purchase-orders/agent-batches.module';

@Module({
  imports: [AgentBatchesModule],
  controllers: [DeliveryBatchesController, DeliveriesController],
  providers: [DeliveryBatchesService],
  exports: [DeliveryBatchesService],
})
export class DeliveryBatchesModule {}
