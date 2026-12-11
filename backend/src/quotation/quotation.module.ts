import { Module } from '@nestjs/common';
import { QuotationController } from './quotation.controller.js';
import { QuotationService } from './quotation.service.js';

// PrismaModule is global, so PrismaService needs no import here.
@Module({
  controllers: [QuotationController],
  providers: [QuotationService],
})
export class QuotationModule {}
