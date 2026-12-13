import { ApiProperty } from '@nestjs/swagger';
import { TemplateConfigResponse } from '../../settings/dto/template-config.dto.js';
import { UserRefResponse } from '../../common/index.js';
import { DocStatus, PaymentMethod } from '../../generated/prisma/client.js';

/**
 * Swagger shape of a receipt row in GET /receipt (a receipt has no lines).
 * Money is a 2-decimal string, dates are YYYY-MM-DD.
 */
export class ReceiptListItemResponse {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'RC-20261212-0001' }) number: string;
  @ApiProperty({ enum: DocStatus }) status: DocStatus;
  @ApiProperty() invoiceId: string;
  @ApiProperty({ example: 'INV-20261211-0001' }) invoiceNumber: string;
  @ApiProperty() customerName: string;
  @ApiProperty({ type: String, nullable: true }) customerAddress: string | null;
  @ApiProperty({ type: String, nullable: true }) customerContact: string | null;
  @ApiProperty({ type: String, nullable: true }) customerTaxId: string | null;
  @ApiProperty({ example: '2026-12-12' }) receiptDate: string;
  @ApiProperty({ example: '2026-12-12' }) paymentDate: string;
  @ApiProperty({ example: '10700.00' }) amount: string;
  @ApiProperty({ enum: PaymentMethod }) paymentMethod: PaymentMethod;
  @ApiProperty({ type: String, nullable: true }) transactionRef: string | null;
  @ApiProperty({ type: String, nullable: true }) receivedBy: string | null;
  @ApiProperty({ type: UserRefResponse }) createdBy: UserRefResponse;
  @ApiProperty({ type: UserRefResponse, nullable: true })
  approvedBy: UserRefResponse | null;
  @ApiProperty({ type: String, nullable: true }) approvedAt: string | null;
  @ApiProperty({ type: String, nullable: true }) rejectReason: string | null;
  @ApiProperty() createdAt: string;
  @ApiProperty() updatedAt: string;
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
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() pageSize: number;
}
