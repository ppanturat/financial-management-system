import { Prisma } from '../generated/prisma/client.js';
import { fakeInvoiceRow, USER_ID } from '../../test/invoice-fixtures.js';
import {
  paidAmountOf,
  remainingAmountOf,
  toInvoice,
  toInvoiceListItem,
} from './invoice.mapper.js';

const dec = (value: string) => new Prisma.Decimal(value);

describe('toInvoice', () => {
  it('maps a row to the docs/api.md JSON: 2-decimal strings, YYYY-MM-DD dates, ISO timestamps', () => {
    expect(toInvoice(fakeInvoiceRow())).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      number: 'INV-20261211-0001',
      status: 'DRAFT',
      quotationId: null,
      quotationNumber: null,
      customerName: 'ABC Co., Ltd.',
      customerAddress: null,
      customerContact: null,
      customerTaxId: null,
      issueDate: '2026-12-11',
      dueDate: '2027-01-10',
      paymentTerms: 'Within 30 days',
      notes: null,
      vatRate: '7.00',
      subtotal: '10000.00',
      vatAmount: '700.00',
      total: '10700.00',
      paidAmount: '0.00',
      remainingAmount: '10700.00',
      createdBy: { id: USER_ID, name: 'Somchai' },
      approvedBy: null,
      approvedAt: null,
      rejectReason: null,
      templateSnapshot: null,
      createdAt: '2026-12-11T05:00:00.000Z',
      updatedAt: '2026-12-11T05:00:00.000Z',
      items: [
        {
          lineNo: 1,
          description: 'Website design',
          quantity: '1.00',
          unitPrice: '10000.00',
          lineTotal: '10000.00',
        },
      ],
    });
  });

  it('does not leak database-only fields', () => {
    const json = toInvoice(fakeInvoiceRow());
    for (const key of [
      'createdById',
      'approvedById',
      'submittedAt',
      'receipts',
    ]) {
      expect(json).not.toHaveProperty(key);
    }
  });

  it('shows the quotation number, approver and reject reason when present', () => {
    const json = toInvoice(
      fakeInvoiceRow({
        quotationId: '33333333-3333-4333-8333-333333333333',
        quotation: { number: 'Q-20261201-0007' },
        status: 'REJECTED',
        approvedBy: { id: 'a1', name: 'Ann' },
        approvedAt: new Date('2026-12-12T01:02:03.000Z'),
        rejectReason: 'Wrong tax id',
      }),
    );
    expect(json.quotationNumber).toBe('Q-20261201-0007');
    expect(json.approvedBy).toEqual({ id: 'a1', name: 'Ann' });
    expect(json.approvedAt).toBe('2026-12-12T01:02:03.000Z');
    expect(json.rejectReason).toBe('Wrong tax id');
  });

  it('keeps the lines in the order given and formats each amount', () => {
    const base = fakeInvoiceRow().items[0];
    const json = toInvoice(
      fakeInvoiceRow({
        items: [
          {
            ...base,
            lineNo: 1,
            quantity: dec('2.5'),
            unitPrice: dec('0.1'),
            lineTotal: dec('0.25'),
          },
          {
            ...base,
            lineNo: 2,
            description: 'Hosting',
            quantity: dec('12'),
            unitPrice: dec('99.99'),
            lineTotal: dec('1199.88'),
          },
        ],
      }),
    );
    expect(json.items.map((i) => i.lineNo)).toEqual([1, 2]);
    expect(json.items[0]).toMatchObject({
      quantity: '2.50',
      unitPrice: '0.10',
      lineTotal: '0.25',
    });
    expect(json.items[1].lineTotal).toBe('1199.88');
  });
});

describe('toInvoiceListItem', () => {
  it('is the detail without items', () => {
    const row = fakeInvoiceRow();
    const {
      items: _items,
      templateSnapshot: _snapshot,
      ...detailWithoutItems
    } = toInvoice(row);
    const item = toInvoiceListItem(row);
    expect(item).toEqual(detailWithoutItems);
    expect(item).not.toHaveProperty('items');
    expect(item).not.toHaveProperty('templateSnapshot');
  });
});

describe('paidAmountOf', () => {
  it('is 0.00 with no receipts', () => {
    expect(paidAmountOf([]).toFixed(2)).toBe('0.00');
  });

  it('adds the APPROVED receipts exactly (no float drift)', () => {
    const paid = paidAmountOf([
      { amount: dec('0.10'), status: 'APPROVED' },
      { amount: dec('0.20'), status: 'APPROVED' },
    ]);
    expect(paid.toFixed(2)).toBe('0.30');
  });

  it('leaves out receipts that are not APPROVED', () => {
    const paid = paidAmountOf([
      { amount: dec('100'), status: 'APPROVED' },
      { amount: dec('20'), status: 'DRAFT' },
      { amount: dec('3'), status: 'SUBMITTED' },
      { amount: dec('0.40'), status: 'REJECTED' },
    ]);
    expect(paid.toFixed(2)).toBe('100.00');
  });

  it('shows up as paidAmount in the JSON', () => {
    const json = toInvoice(
      fakeInvoiceRow({
        receipts: [
          { amount: dec('5000'), status: 'APPROVED' },
          { amount: dec('700.50'), status: 'APPROVED' },
        ],
      }),
    );
    expect(json.paidAmount).toBe('5700.50');
  });
});

describe('remainingAmountOf', () => {
  it('is the whole total with no receipts', () => {
    expect(remainingAmountOf(dec('10700'), []).toFixed(2)).toBe('10700.00');
  });

  it('subtracts DRAFT, SUBMITTED and APPROVED receipts but not REJECTED ones (D9)', () => {
    const left = remainingAmountOf(dec('10700'), [
      { amount: dec('1000'), status: 'DRAFT' },
      { amount: dec('2000'), status: 'SUBMITTED' },
      { amount: dec('3000'), status: 'APPROVED' },
      { amount: dec('4000'), status: 'REJECTED' },
    ]);
    expect(left.toFixed(2)).toBe('4700.00');
  });

  it('is 0.00, never negative, when fully received', () => {
    const left = remainingAmountOf(dec('10700'), [
      { amount: dec('10700'), status: 'APPROVED' },
    ]);
    expect(left.toFixed(2)).toBe('0.00');
  });

  it('shows up as remainingAmount in the JSON', () => {
    const json = toInvoice(
      fakeInvoiceRow({
        receipts: [
          { amount: dec('5000'), status: 'SUBMITTED' },
          { amount: dec('700.50'), status: 'APPROVED' },
        ],
      }),
    );
    expect(json.remainingAmount).toBe('4999.50');
    expect(json.paidAmount).toBe('700.50');
  });
});
