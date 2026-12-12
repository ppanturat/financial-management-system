import { formatDateOnly } from '../common/index.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ReceiptResponse } from './dto/receipt-response.dto.js';

/** What to load with a receipt so it can be mapped (list, detail and writes). */
export const receiptInclude = {
  createdBy: { select: { id: true, name: true } },
  approvedBy: { select: { id: true, name: true } },
  invoice: { select: { number: true } },
} satisfies Prisma.ReceiptInclude;

export type ReceiptRow = Prisma.ReceiptGetPayload<{
  include: typeof receiptInclude;
}>;

const userRef = (user: { id: string; name: string } | null) =>
  user ? { id: user.id, name: user.name } : null;

/** A database row to the receipt JSON of docs/api.md. */
export function toReceipt(row: ReceiptRow): ReceiptResponse {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    invoiceId: row.invoiceId,
    invoiceNumber: row.invoice.number,
    customerName: row.customerName,
    customerAddress: row.customerAddress,
    customerContact: row.customerContact,
    customerTaxId: row.customerTaxId,
    receiptDate: formatDateOnly(row.receiptDate),
    paymentDate: formatDateOnly(row.paymentDate),
    amount: row.amount.toFixed(2),
    paymentMethod: row.paymentMethod,
    transactionRef: row.transactionRef,
    receivedBy: row.receivedBy,
    createdBy: userRef(row.createdBy)!,
    approvedBy: userRef(row.approvedBy),
    approvedAt: row.approvedAt?.toISOString() ?? null,
    rejectReason: row.rejectReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
