import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ActivityLogsModule } from './activity-logs/activity-logs.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { RequestLoggerMiddleware } from './common/request-logger.middleware.js';
import { HealthModule } from './health/health.module.js';
import { InvoiceModule } from './invoice/invoice.module.js';
import { LineModule } from './line/line.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { QuotationModule } from './quotation/quotation.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { ReceiptModule } from './receipt/receipt.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    HealthModule,
    QuotationModule,
    InvoiceModule,
    ReceiptModule,
    SettingsModule,
    UsersModule,
    ActivityLogsModule,
    RealtimeModule,
    LineModule,
    DashboardModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*');
  }
}
