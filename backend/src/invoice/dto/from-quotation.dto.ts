import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { IsDecimalString } from '../../common/index.js';

/**
 * Optional body of POST /invoice/from-quotation/:quotationId (D22). Everything
 * else on the invoice comes from the quotation, so nothing else is accepted:
 * the global ValidationPipe answers 400 to any other field.
 */
export class FromQuotationDto {
  @ApiPropertyOptional({
    example: '40.00',
    default: '100',
    description:
      'Share of the quotation subtotal to invoice: above 0, at most 100, at most 2 decimals, sent as a string. Omitted or 100 copies the whole quotation; less makes one summary line.',
  })
  @IsOptional()
  @IsDecimalString({ intDigits: 3, minExclusive: true, max: '100' })
  percent?: string;
}
