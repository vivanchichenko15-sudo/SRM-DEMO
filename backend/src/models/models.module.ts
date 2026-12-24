import { Module } from '@nestjs/common';
import { ModelsService } from './models.service';
import { ModelsController } from './models.controller';
import { ModelInstancesController } from './model-instances.controller';
import { ModelInstancesService } from './model-instances.service';

@Module({
  controllers: [ModelsController, ModelInstancesController],
  providers: [ModelsService, ModelInstancesService],
  exports: [ModelsService, ModelInstancesService],
})
export class ModelsModule {}
