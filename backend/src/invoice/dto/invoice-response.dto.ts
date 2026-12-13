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
  @ApiProperty({ example: 1 }) lineNo: number;
  @ApiProperty({ example: 'Website design' }) description: string;
  @ApiProperty({ example: '1.00' }) quantity: string;
  @ApiProperty({ example: '10000.00' }) unitPrice: string;
  @ApiProperty({ example: '10000.00' }) lineTotal: string;
}

/** One row of GET /invoice: everything in the detail except the items. */
export class InvoiceListItemResponse {
  @ApiProperty({ example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b' }) id: string;
  @ApiProperty({ example: 'INV-20261211-0001' }) number: string;
  @ApiProperty({ enum: DocStatus }) status: DocStatus;
  @ApiProperty({
    type: String,
    nullable: true,
    example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b',
  })
  quotationId: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Q-20261211-0001' })
  quotationNumber: string | null;
  @ApiProperty({ example: 'Siam Trading Co., Ltd.' }) customerName: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: '99 Sukhumvit Rd, Khlong Toei, Bangkok 10110',
  })
  customerAddress: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Khun Malee, 081-234-5678',
  })
  customerContact: string | null;
  @ApiProperty({ type: String, nullable: true, example: '0105551234567' })
  customerTaxId: string | null;
  @ApiProperty({ example: '2026-12-11' }) issueDate: string;
  @ApiProperty({ example: '2027-01-10' }) dueDate: string;
  @ApiProperty({ example: 'Net 30' }) paymentTerms: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Price valid for 30 days',
  })
  notes: string | null;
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
  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-12-12T04:30:00.000Z',
  })
  approvedAt: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Please add the delivery fee',
  })
  rejectReason: string | null;
  @ApiProperty({ example: '2026-12-11T03:15:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-12-11T03:15:00.000Z' }) updatedAt: string;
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
  @ApiProperty({ example: 42 }) total: number;
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: 20 }) pageSize: number;
}
