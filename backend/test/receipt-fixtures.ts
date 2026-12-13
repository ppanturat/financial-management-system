import { Prisma } from '../src/generated/prisma/client.js';
import type { ReceiptRow } from '../src/receipt/receipt.mapper.js';
import { INVOICE_ID, USER_ID } from './invoice-fixtures.js';

export const RECEIPT_ID = '55555555-5555-4555-8555-555555555555';

const created = new Date('2026-12-12T05:00:00.000Z');

/** A full receipt row as Prisma returns it with `receiptInclude`: 1000.00 by bank transfer, DRAFT, owned by USER_ID. */
export function fakeReceiptRow(
  overrides: Partial<ReceiptRow> = {},
): ReceiptRow {
  return {
    id: RECEIPT_ID,
    number: 'RC-20261212-0001',
    invoiceId: INVOICE_ID,
    receiptDate: new Date('2026-12-12T00:00:00.000Z'),
    paymentDate: new Date('2026-12-11T00:00:00.000Z'),
    amount: new Prisma.Decimal('1000'),
    paymentMethod: 'BANK_TRANSFER',
    transactionRef: 'TX123',
    receivedBy: null,
    customerName: 'ABC Co., Ltd.',
    customerAddress: '123 Road, Bangkok',
    customerContact: null,
    customerTaxId: null,
    status: 'DRAFT',
    createdById: USER_ID,
    submittedAt: null,
    approvedById: null,
    approvedAt: null,
    rejectedById: null,
    rejectedAt: null,
    rejectReason: null,
    templateSnapshot: null,
    createdAt: created,
    updatedAt: created,
    createdBy: { id: USER_ID, name: 'Somchai' },
    approvedBy: null,
    invoice: { number: 'INV-20261211-0001' },
    ...overrides,
  };
}
