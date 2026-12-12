import { Module } from '@nestjs/common';
import { NotificationInboxService } from './notification-inbox.service.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

// notify() is internal (NotificationsService); the controller is the list API.
// Quotation, invoice and receipt import this module, which registers the routes.
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationInboxService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
