import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  Validate,
  ValidateIf,
  ValidateNested,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';
import {
  DEFAULT_ACCENT,
  DEFAULT_TEMPLATE_CONFIG,
  hasUnsupportedText,
  isReadableAccent,
  MAX_TERMS_LENGTH,
  MAX_TITLE_LENGTH,
} from '../template-config.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

@ValidatorConstraint({ name: 'readableAccent', async: false })
class ReadableAccent implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && isReadableAccent(value);
  }
  defaultMessage(): string {
    return 'accentColor is too light: white text on it needs a contrast of at least 4.5:1. Pick a darker colour';
  }
}

@ValidatorConstraint({ name: 'printableText', async: false })
class PrintableText implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value !== 'string' || !hasUnsupportedText(value);
  }
  defaultMessage(args?: ValidationArguments): string {
    return `${args?.property ?? 'text'} can only use English (Latin) letters, numbers and common symbols. Thai, other scripts and emoji print as empty boxes in the PDFs (D26)`;
  }
}

/**
 * A field that may be left out (undefined) but never null: null is a 400, it does not reset the
 * field. Only `terms` accepts null (api.md).
 */
const OptionalNotNull = () => ValidateIf((_o: unknown, value: unknown) => value !== undefined);

const Title = (example: string) =>
  applyDecorators(
    ApiPropertyOptional({ example, minLength: 1, maxLength: MAX_TITLE_LENGTH }),
    OptionalNotNull(),
    Transform(trim),
    IsString(),
    MinLength(1),
    MaxLength(MAX_TITLE_LENGTH),
    Validate(PrintableText),
  );

const Flag = (description: string) =>
  applyDecorators(ApiPropertyOptional({ type: Boolean, description }), OptionalNotNull(), IsBoolean());

export class TemplateTitlesDto {
  @Title('QUOTATION') quotation?: string;
  @Title('INVOICE') invoice?: string;
  @Title('RECEIPT') receipt?: string;
}

/**
 * `templateConfig` in PATCH /settings/company. Send only what changes: a field left out keeps its
 * stored value. Unknown keys are a 400 (global ValidationPipe).
 */
export class TemplateConfigDto {
  @ApiPropertyOptional({
    example: DEFAULT_ACCENT,
    description: 'Hex colour #RRGGBB. White text on it must have a contrast of at least 4.5:1.',
  })
  @OptionalNotNull()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^#[0-9A-F]{6}$/, { message: 'accentColor must be a colour written as #RRGGBB' })
  @Validate(ReadableAccent)
  accentColor?: string;

  @ApiPropertyOptional({ type: TemplateTitlesDto })
  @OptionalNotNull()
  @ValidateNested()
  @Type(() => TemplateTitlesDto)
  titles?: TemplateTitlesDto;

  @Flag('Show the company logo in the header') showLogo?: boolean;
  @Flag('Show the bank block on invoices') showBankDetails?: boolean;
  @Flag('Show the Notes block') showNotes?: boolean;
  @Flag('Show Prepared by / Approved by (and the receipt signature line)') showSignatures?: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MAX_TERMS_LENGTH,
    example: 'Payment is due within 15 days. Late payments may incur a fee.',
    description: 'Extra "Terms" block on every document. null or "" removes it.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX_TERMS_LENGTH)
  @Validate(PrintableText)
  terms?: string | null;
}

/** What GET and PATCH /settings/company return in `templateConfig`: always complete. */
export class TemplateTitlesResponse {
  @ApiProperty({ example: DEFAULT_TEMPLATE_CONFIG.titles.quotation }) quotation: string;
  @ApiProperty({ example: DEFAULT_TEMPLATE_CONFIG.titles.invoice }) invoice: string;
  @ApiProperty({ example: DEFAULT_TEMPLATE_CONFIG.titles.receipt }) receipt: string;
}

export class TemplateConfigResponse {
  @ApiProperty({ example: DEFAULT_ACCENT }) accentColor: string;
  @ApiProperty({ type: TemplateTitlesResponse }) titles: TemplateTitlesResponse;
  @ApiProperty({ example: true }) showLogo: boolean;
  @ApiProperty({ example: true }) showBankDetails: boolean;
  @ApiProperty({ example: true }) showNotes: boolean;
  @ApiProperty({ example: true }) showSignatures: boolean;
  @ApiProperty({ type: String, nullable: true, example: 'Payment within 30 days.' }) terms: string | null;
}
