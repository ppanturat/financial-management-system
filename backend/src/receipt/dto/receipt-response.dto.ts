import { ApiProperty } from '@nestjs/swagger';
import { TemplateConfigResponse } from '../../settings/dto/template-config.dto.js';
import { UserRefResponse } from '../../common/index.js';
import { DocStatus, PaymentMethod } from '../../generated/prisma/client.js';

/**
 * Swagger shape of a receipt row in GET /receipt (a receipt has no lines).
 * Money is a 2-decimal string, dates are YYYY-MM-DD.
 */
export class ReceiptListItemResponse {
  @ApiProperty({ example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b' }) id: string;
  @ApiProperty({ example: 'RC-20261212-0001' }) number: string;
  @ApiProperty({ enum: DocStatus }) status: DocStatus;
  @ApiProperty({ example: '5a6b7c8d-1e2f-4a3b-8c9d-0e1f2a3b4c5d' })
  invoiceId: string;
  @ApiProperty({ example: 'INV-20261211-0001' }) invoiceNumber: string;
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
  @ApiProperty({ example: '2026-12-12' }) receiptDate: string;
  @ApiProperty({ example: '2026-12-12' }) paymentDate: string;
  @ApiProperty({ example: '10700.00' }) amount: string;
  @ApiProperty({ enum: PaymentMethod, example: 'BANK_TRANSFER' })
  paymentMethod: PaymentMethod;
  @ApiProperty({ type: String, nullable: true, example: 'TRX-0012345' })
  transactionRef: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Khun Malee' })
  receivedBy: string | null;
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

/**
 * A single receipt (POST, GET /receipt/:id, PUT): the list fields plus the
 * template snapshot (D29). Also the `ReceiptDetail` the receipt PDF reads.
 */
export class ReceiptResponse extends ReceiptListItemResponse {
  @ApiProperty({
    type: TemplateConfigResponse,
    nullable: true,
    description:
      'The print template this document keeps, saved on approve (D29). null until approved: the PDF then uses the current company template.',
  })
  templateSnapshot: TemplateConfigResponse | null;
}

/** Response of GET /receipt. */
export class ReceiptListResponse {
  @ApiProperty({ type: [ReceiptListItemResponse] })
  data: ReceiptListItemResponse[];
  @ApiProperty({ example: 42 }) total: number;
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: 20 }) pageSize: number;
}
