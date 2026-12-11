import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';

// No controllers: notify() is internal. Import this module where it is needed.
@Module({
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
