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
  ValidateNested,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import {
  DEFAULT_ACCENT,
  DEFAULT_TEMPLATE_CONFIG,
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

const Title = (example: string) =>
  applyDecorators(
    ApiPropertyOptional({ example, minLength: 1, maxLength: MAX_TITLE_LENGTH }),
    IsOptional(),
    Transform(trim),
    IsString(),
    MinLength(1),
    MaxLength(MAX_TITLE_LENGTH),
  );

const Flag = (description: string) =>
  applyDecorators(ApiPropertyOptional({ type: Boolean, description }), IsOptional(), IsBoolean());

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
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^#[0-9A-F]{6}$/, { message: 'accentColor must be a colour written as #RRGGBB' })
  @Validate(ReadableAccent)
  accentColor?: string;

  @ApiPropertyOptional({ type: TemplateTitlesDto })
  @IsOptional()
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
  @ApiProperty() showLogo: boolean;
  @ApiProperty() showBankDetails: boolean;
  @ApiProperty() showNotes: boolean;
  @ApiProperty() showSignatures: boolean;
  @ApiProperty({ type: String, nullable: true }) terms: string | null;
}
