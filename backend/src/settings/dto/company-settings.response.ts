import { ApiProperty } from '@nestjs/swagger';
import { TemplateConfigResponse } from './template-config.dto.js';

/** Response of GET and PATCH /settings/company. Same field names as the PDF type CompanySettings. */
export class CompanySettingsResponse {
  @ApiProperty() companyName: string;
  @ApiProperty() address: string;
  @ApiProperty() phone: string;
  @ApiProperty() email: string;
  @ApiProperty() taxId: string;
  @ApiProperty({ description: 'Public URL of the logo, "" until one is uploaded' })
  logoUrl: string;
  @ApiProperty({ type: String, nullable: true }) headerText: string | null;
  @ApiProperty({ type: String, nullable: true }) footerText: string | null;
  @ApiProperty() bankName: string;
  @ApiProperty() bankAccountName: string;
  @ApiProperty() bankAccountNo: string;
  @ApiProperty() swiftCode: string;
  @ApiProperty() financeEmail: string;
  @ApiProperty({ example: '7.00' }) defaultVatRate: string;
  @ApiProperty({ example: 30 }) defaultQuoteValidDays: number;
  @ApiProperty({ type: TemplateConfigResponse, description: 'Always complete: defaults fill any gap (D24)' })
  templateConfig: TemplateConfigResponse;
  @ApiProperty() updatedAt: string;
}

/** Response of POST /settings/company/logo. */
export class LogoUploadResponse {
  @ApiProperty() logoUrl: string;
}
