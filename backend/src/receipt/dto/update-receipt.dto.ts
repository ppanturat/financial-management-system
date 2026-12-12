import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  IsDateOnly,
  IsDecimalString,
  MONEY_INT_DIGITS,
} from '../../common/index.js';
import { PaymentMethod } from '../../generated/prisma/client.js';

/** Leading and trailing spaces are never meaningful in these fields. */
const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Body of PUT /receipt/:id: a full update. The invoice and the customer are
 * not here: they are fixed when the receipt is created (the customer is
 * copied from the invoice), and the global ValidationPipe answers 400 to any
 * field not listed (invoiceId, number, status, customerName...).
 */
export class UpdateReceiptDto {
  @ApiPropertyOptional({
    example: '2026-12-12',
    description:
      'YYYY-MM-DD; Bangkok today if left out on create, kept if left out on edit',
  })
  @IsOptional()
  @IsDateOnly()
  receiptDate?: string;

  @ApiProperty({ example: '2026-12-12', description: 'YYYY-MM-DD' })
  @IsDateOnly()
  paymentDate: string;

  @ApiProperty({
    example: '10700.00',
    description:
      'Greater than 0, at most 2 decimals, sent as a string. With the invoice’s other receipts that are not REJECTED it may not exceed the invoice total (D9, D15)',
  })
  @IsDecimalString({ intDigits: MONEY_INT_DIGITS, minExclusive: true })
  amount: string;

  @ApiProperty({ enum: PaymentMethod, example: 'BANK_TRANSFER' })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'TX123' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  transactionRef?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Somchai',
    description: 'Printed name of the person who received the money',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  receivedBy?: string | null;
}
