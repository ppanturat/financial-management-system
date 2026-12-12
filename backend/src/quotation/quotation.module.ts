import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { QuotationController } from './quotation.controller.js';
import { QuotationService } from './quotation.service.js';

// PrismaModule is global, so PrismaService needs no import here.
@Module({
  imports: [NotificationsModule, RealtimeModule],
  controllers: [QuotationController],
  providers: [QuotationService],
})
export class QuotationModule {}
