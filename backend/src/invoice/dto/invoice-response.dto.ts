import { ApiProperty } from '@nestjs/swagger';
import { TemplateConfigResponse } from '../../settings/dto/template-config.dto.js';
import { UserRefResponse } from '../../common/index.js';
import { DocStatus } from '../../generated/prisma/client.js';

/**
 * Swagger shapes for the invoice responses; they match docs/api.md and are also
 * the types the mapper returns. Money is a 2-decimal string, dates are
 * YYYY-MM-DD, timestamps are ISO 8601.
 */
export class InvoiceItemResponse {
  @ApiProperty() lineNo: number;
  @ApiProperty() description: string;
  @ApiProperty({ example: '1.00' }) quantity: string;
  @ApiProperty({ example: '10000.00' }) unitPrice: string;
  @ApiProperty({ example: '10000.00' }) lineTotal: string;
}

/** One row of GET /invoice: everything in the detail except the items. */
export class InvoiceListItemResponse {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'INV-20261211-0001' }) number: string;
  @ApiProperty({ enum: DocStatus }) status: DocStatus;
  @ApiProperty({ type: String, nullable: true }) quotationId: string | null;
  @ApiProperty({ type: String, nullable: true }) quotationNumber: string | null;
  @ApiProperty() customerName: string;
  @ApiProperty({ type: String, nullable: true }) customerAddress: string | null;
  @ApiProperty({ type: String, nullable: true }) customerContact: string | null;
  @ApiProperty({ type: String, nullable: true }) customerTaxId: string | null;
  @ApiProperty({ example: '2026-12-11' }) issueDate: string;
  @ApiProperty({ example: '2027-01-10' }) dueDate: string;
  @ApiProperty() paymentTerms: string;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ example: '7.00' }) vatRate: string;
  @ApiProperty({ example: '10000.00' }) subtotal: string;
  @ApiProperty({ example: '700.00' }) vatAmount: string;
  @ApiProperty({ example: '10700.00' }) total: string;
  @ApiProperty({
    example: '0.00',
    description: 'Sum of this invoice’s APPROVED receipts',
  })
  paidAmount: string;
  @ApiProperty({
    example: '10700.00',
    description:
      'The most a new receipt may be: total minus this invoice’s receipts that are not REJECTED (D9, D15), never below 0',
  })
  remainingAmount: string;
  @ApiProperty({ type: UserRefResponse }) createdBy: UserRefResponse;
  @ApiProperty({ type: UserRefResponse, nullable: true })
  approvedBy: UserRefResponse | null;
  @ApiProperty({ type: String, nullable: true }) approvedAt: string | null;
  @ApiProperty({ type: String, nullable: true }) rejectReason: string | null;
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
}

/** Response of POST /invoice and GET /invoice/:id. */
export class InvoiceResponse extends InvoiceListItemResponse {
  @ApiProperty({ type: [InvoiceItemResponse] }) items: InvoiceItemResponse[];
  @ApiProperty({
    type: TemplateConfigResponse,
    nullable: true,
    description:
      'The print template this document keeps, saved on approve (D29). null until approved: the PDF then uses the current company template.',
  })
  templateSnapshot: TemplateConfigResponse | null;
}

/** Response of GET /invoice. */
export class InvoiceListResponse {
  @ApiProperty({ type: [InvoiceListItemResponse] })
  data: InvoiceListItemResponse[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() pageSize: number;
}
