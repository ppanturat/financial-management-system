import { Prisma } from '../src/generated/prisma/client.js';
import type { InvoiceRow } from '../src/invoice/invoice.mapper.js';

export const USER_ID = '00000000-0000-4000-8000-000000000001';
export const OTHER_USER_ID = '00000000-0000-4000-8000-000000000002';
export const ADMIN_ID = '00000000-0000-4000-8000-0000000000aa';
export const INVOICE_ID = '11111111-1111-4111-8111-111111111111';

const dec = (value: string) => new Prisma.Decimal(value);
const created = new Date('2026-12-11T05:00:00.000Z');

/** A full invoice row as Prisma returns it with `invoiceInclude`: 1 line, 10000.00 + 7% VAT, DRAFT. */
export function fakeInvoiceRow(
  overrides: Partial<InvoiceRow> = {},
): InvoiceRow {
  return {
    id: INVOICE_ID,
    number: 'INV-20261211-0001',
    quotationId: null,
    issueDate: new Date('2026-12-11T00:00:00.000Z'),
    dueDate: new Date('2027-01-10T00:00:00.000Z'),
    paymentTerms: 'Within 30 days',
    notes: null,
    subtotal: dec('10000'),
    vatRate: dec('7'),
    vatAmount: dec('700'),
    total: dec('10700'),
    customerName: 'ABC Co., Ltd.',
    customerAddress: null,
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
    createdAt: created,
    updatedAt: created,
    items: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        quotationId: null,
        invoiceId: INVOICE_ID,
        lineNo: 1,
        description: 'Website design',
        quantity: dec('1'),
        unitPrice: dec('10000'),
        lineTotal: dec('10000'),
        createdAt: created,
        updatedAt: created,
      },
    ],
    createdBy: { id: USER_ID, name: 'Somchai' },
    approvedBy: null,
    quotation: null,
    receipts: [],
    ...overrides,
  };
}
