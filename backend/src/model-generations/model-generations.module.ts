import { Module } from '@nestjs/common';
import { ModelGenerationsService } from './model-generations.service';
import { ModelGenerationsController } from './model-generations.controller';

@Module({
  controllers: [ModelGenerationsController],
  providers: [ModelGenerationsService],
  exports: [ModelGenerationsService],
})
export class ModelGenerationsModule {}
