import { ApiProperty } from '@nestjs/swagger';
import { TemplateConfigResponse } from './template-config.dto.js';

/** Response of GET and PATCH /settings/company. Same field names as the PDF type CompanySettings. */
export class CompanySettingsResponse {
  @ApiProperty({ example: 'Bangkok Bright Co., Ltd.' }) companyName: string;
  @ApiProperty({ example: '123 Rama IV Rd, Pathum Wan, Bangkok 10330' })
  address: string;
  @ApiProperty({ example: '02-123-4567' }) phone: string;
  @ApiProperty({ example: 'hello@bangkokbright.example' }) email: string;
  @ApiProperty({ example: '0105559876543' }) taxId: string;
  @ApiProperty({
    description: 'Public URL of the logo, "" until one is uploaded',
    example:
      'https://<project>.supabase.co/storage/v1/object/public/company-assets/logo-1734000000.png',
  })
  logoUrl: string;
  @ApiProperty({ type: String, nullable: true, example: null }) headerText:
    string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Thank you for your business',
  })
  footerText: string | null;
  @ApiProperty({ example: 'Kasikornbank' }) bankName: string;
  @ApiProperty({ example: 'Bangkok Bright Co., Ltd.' }) bankAccountName: string;
  @ApiProperty({ example: '123-4-56789-0' }) bankAccountNo: string;
  @ApiProperty({ example: 'KASITHBK' }) swiftCode: string;
  @ApiProperty({ example: 'finance@bangkokbright.example' })
  financeEmail: string;
  @ApiProperty({ example: '7.00' }) defaultVatRate: string;
  @ApiProperty({ example: 30 }) defaultQuoteValidDays: number;
  @ApiProperty({
    type: TemplateConfigResponse,
    description: 'Always complete: defaults fill any gap (D24)',
  })
  templateConfig: TemplateConfigResponse;
  @ApiProperty({ example: '2026-12-11T03:15:00.000Z' }) updatedAt: string;
}

/** Response of POST /settings/company/logo. */
export class LogoUploadResponse {
  @ApiProperty({
    example:
      'https://<project>.supabase.co/storage/v1/object/public/company-assets/logo-1734000000.png',
  })
  logoUrl: string;
}
