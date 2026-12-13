import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsDecimalString } from '../../common/index.js';
import { TemplateConfigDto } from './template-config.dto.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** PATCH leaves a field out to keep it. A field that is sent must not be null (NOT NULL column). */
const sent = (_: unknown, value: unknown): boolean => value !== undefined;

/** Required text column: optional here, "" allowed, null rejected. */
const Text = (max: number, example: string) =>
  applyDecorators(
    ApiPropertyOptional({ example, maxLength: max }),
    Transform(trim),
    ValidateIf(sent),
    IsString(),
    MaxLength(max),
  );

/** Nullable text column: null or "" clears it. */
const NullableText = (max: number, example: string) =>
  applyDecorators(
    ApiPropertyOptional({ type: String, nullable: true, example, maxLength: max }),
    IsOptional(),
    Transform(trim),
    IsString(),
    MaxLength(max),
  );

/** An e-mail address, or "" while the admin has not filled it in yet. */
const EmailOrEmpty = (example: string) =>
  applyDecorators(
    ApiPropertyOptional({ example, maxLength: 254 }),
    Transform(trim),
    ValidateIf((_: unknown, value: unknown) => value !== undefined && value !== ''),
    IsEmail(),
    MaxLength(254),
  );

/**
 * Body of PATCH /settings/company. Send only the fields to change. There is no
 * logoUrl on purpose: only POST /settings/company/logo sets it.
 */
export class UpdateCompanySettingsDto {
  @Text(200, 'ABC Co., Ltd.') companyName?: string;
  @Text(500, '123 Road, Bangkok') address?: string;
  @Text(50, '02-123-4567') phone?: string;
  @EmailOrEmpty('hello@abc.example') email?: string;
  @Text(50, '0105500000000') taxId?: string;
  @NullableText(500, 'Thank you for your business') headerText?: string | null;
  @NullableText(500, 'Goods remain our property until paid') footerText?: string | null;
  @Text(100, 'Example Bank') bankName?: string;
  @Text(200, 'ABC Co., Ltd.') bankAccountName?: string;
  @Text(50, '123-4-56789-0') bankAccountNo?: string;
  @Text(20, 'EXAMTHBK') swiftCode?: string;
  @EmailOrEmpty('finance@abc.example') financeEmail?: string;

  @ApiPropertyOptional({ example: '7.00', description: '0 to 100, at most 2 decimals, sent as a string' })
  @ValidateIf(sent)
  @IsDecimalString({ intDigits: 3, max: '100' })
  defaultVatRate?: string;

  @ApiPropertyOptional({ example: 30, minimum: 1, maximum: 365 })
  @ValidateIf(sent)
  @IsInt()
  @Min(1)
  @Max(365)
  defaultQuoteValidDays?: number;

  @ApiPropertyOptional({
    type: TemplateConfigDto,
    description: 'Print template options (D24). Send only the fields to change.',
  })
  // Left out = unchanged. null is a 400: IsOptional would let it through and the merge would crash.
  @ValidateIf((_: unknown, value: unknown) => value !== undefined)
  @IsObject({ message: 'templateConfig must be an object; leave it out to keep the stored one' })
  @ValidateNested()
  @Type(() => TemplateConfigDto)
  templateConfig?: TemplateConfigDto;
}
