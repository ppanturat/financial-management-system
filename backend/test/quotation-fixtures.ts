import { Prisma } from '../src/generated/prisma/client.js';
import type { QuotationRow } from '../src/quotation/quotation.mapper.js';

export { ADMIN_ID, OTHER_USER_ID, USER_ID } from './invoice-fixtures.js';
import { USER_ID } from './invoice-fixtures.js';

export const QUOTATION_ID = '33333333-3333-4333-8333-333333333333';

const dec = (value: string) => new Prisma.Decimal(value);
const created = new Date('2026-12-11T05:00:00.000Z');

/** A full quotation row as Prisma returns it with `quotationInclude`: 1 line, 10000.00 + 7% VAT, DRAFT. */
export function fakeQuotationRow(
  overrides: Partial<QuotationRow> = {},
): QuotationRow {
  return {
    id: QUOTATION_ID,
    number: 'Q-20261211-0001',
    issueDate: new Date('2026-12-11T00:00:00.000Z'),
    validUntil: new Date('2027-01-10T00:00:00.000Z'),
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
    templateSnapshot: null,
    createdAt: created,
    updatedAt: created,
    items: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        quotationId: QUOTATION_ID,
        invoiceId: null,
        lineNo: 1,
        description: 'Website design',
        quantity: dec('1'),
        unitPrice: dec('10000'),
        lineTotal: dec('10000'),
        createdAt: created,
        updatedAt: created,
      },
    ],
    invoices: [],
    createdBy: { id: USER_ID, name: 'Somchai' },
    approvedBy: null,
    ...overrides,
  };
}
