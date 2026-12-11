import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  IsDateOnly,
  IsDecimalString,
  MONEY_INT_DIGITS,
} from '../../common/index.js';

/** Leading and trailing spaces are never meaningful in these fields. */
const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export const MAX_ITEMS = 100;

/** One line of a quotation. Money and quantity are strings, as in docs/api.md. */
export class QuotationItemDto {
  @ApiProperty({ example: 'Website design', maxLength: 500 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description: string;

  @ApiProperty({
    example: '1',
    description: 'Greater than 0, at most 2 decimals, sent as a string',
  })
  @IsDecimalString({ intDigits: MONEY_INT_DIGITS, minExclusive: true })
  quantity: string;

  @ApiProperty({
    example: '10000.00',
    description: '0 or more, at most 2 decimals, sent as a string',
  })
  @IsDecimalString({ intDigits: MONEY_INT_DIGITS })
  unitPrice: string;
}

/**
 * Body of POST /quotation and PUT /quotation/:id. There are no
 * total fields: the server calculates them, and the global ValidationPipe
 * answers 400 to any field not listed here (number, status...).
 */
export class CreateQuotationDto {
  @ApiProperty({ example: 'ABC Co., Ltd.', maxLength: 200 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  customerName: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '123 Road, Bangkok',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  customerAddress?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'abc@example.com',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  customerContact?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '0105500000000',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(30)
  customerTaxId?: string | null;

  @ApiPropertyOptional({
    example: '2026-12-11',
    description:
      'YYYY-MM-DD. When omitted: today in Bangkok on create, the stored date on update.',
  })
  @IsOptional()
  @IsDateOnly()
  issueDate?: string;

  @ApiProperty({
    example: '2027-01-10',
    description: 'YYYY-MM-DD, not before issueDate',
  })
  @IsDateOnly()
  validUntil: string;

  @ApiProperty({
    example: '7.00',
    description: 'Percent, 0 to 100, at most 2 decimals, sent as a string',
  })
  @IsDecimalString({ intDigits: 3, max: '100' })
  vatRate: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiProperty({ type: [QuotationItemDto], minItems: 1, maxItems: MAX_ITEMS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => QuotationItemDto)
  items: QuotationItemDto[];
}

/** Body of PUT /quotation/:id: a full update, same fields as create. */
export class UpdateQuotationDto extends CreateQuotationDto {}
