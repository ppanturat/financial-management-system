import { ApiProperty } from '@nestjs/swagger';
import { UserRefResponse } from '../../common/index.js';
import { DocStatus, PaymentMethod } from '../../generated/prisma/client.js';

/**
 * Swagger shape of a receipt (detail and list rows are the same: a receipt
 * has no lines). Also the type the mapper returns and the `ReceiptDetail`
 * the receipt PDF reads. Money is a 2-decimal string, dates are YYYY-MM-DD.
 */
export class ReceiptResponse {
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

/** Response of GET /receipt. */
export class ReceiptListResponse {
  @ApiProperty({ type: [ReceiptResponse] }) data: ReceiptResponse[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() pageSize: number;
}
