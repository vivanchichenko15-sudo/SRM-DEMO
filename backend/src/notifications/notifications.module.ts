import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';

import { ProcurementSettingsService } from '../common/procurement-settings.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, ProcurementSettingsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
