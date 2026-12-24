import { Module } from '@nestjs/common';
import { SubnodesService } from './subnodes.service';
import { SubnodesController } from './subnodes.controller';

@Module({
  controllers: [SubnodesController],
  providers: [SubnodesService],
  exports: [SubnodesService],
})
export class SubnodesModule {}
