import { Prisma } from '../generated/prisma/client.js';
import { fakeQuotationRow, USER_ID } from '../../test/quotation-fixtures.js';
import { toQuotation, toQuotationListItem } from './quotation.mapper.js';

const dec = (value: string) => new Prisma.Decimal(value);

describe('toQuotation', () => {
  it('maps a row to the docs/api.md JSON: 2-decimal strings, YYYY-MM-DD dates, ISO timestamps', () => {
    expect(toQuotation(fakeQuotationRow())).toEqual({
      id: '33333333-3333-4333-8333-333333333333',
      number: 'Q-20261211-0001',
      status: 'DRAFT',
      customerName: 'ABC Co., Ltd.',
      customerAddress: null,
      customerContact: null,
      customerTaxId: null,
      issueDate: '2026-12-11',
      validUntil: '2027-01-10',
      notes: null,
      vatRate: '7.00',
      subtotal: '10000.00',
      vatAmount: '700.00',
      total: '10700.00',
      createdBy: { id: USER_ID, name: 'Somchai' },
      approvedBy: null,
      approvedAt: null,
      rejectReason: null,
      templateSnapshot: null,
      createdAt: '2026-12-11T05:00:00.000Z',
      updatedAt: '2026-12-11T05:00:00.000Z',
      invoicedSubtotal: '0.00',
      remainingSubtotal: '10000.00',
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

  it('sums the loaded invoices into invoicedSubtotal and remainingSubtotal (D22)', () => {
    const json = toQuotation(
      fakeQuotationRow({
        invoices: [{ subtotal: dec('4000') }, { subtotal: dec('2500.5') }],
      }),
    );
    expect(json.invoicedSubtotal).toBe('6500.50');
    expect(json.remainingSubtotal).toBe('3499.50');
  });

  it('shows 0.00 remaining when the quotation is fully invoiced', () => {
    const json = toQuotation(
      fakeQuotationRow({ invoices: [{ subtotal: dec('10000') }] }),
    );
    expect(json.invoicedSubtotal).toBe('10000.00');
    expect(json.remainingSubtotal).toBe('0.00');
  });

  it('never shows a negative remainingSubtotal', () => {
    const json = toQuotation(
      fakeQuotationRow({ invoices: [{ subtotal: dec('12000') }] }),
    );
    expect(json.invoicedSubtotal).toBe('12000.00');
    expect(json.remainingSubtotal).toBe('0.00');
  });

  it('does not leak the invoice rows', () => {
    const json = toQuotation(
      fakeQuotationRow({ invoices: [{ subtotal: dec('100') }] }),
    );
    expect(json).not.toHaveProperty('invoices');
  });

  it('does not leak database-only fields', () => {
    const json = toQuotation(fakeQuotationRow());
    for (const key of [
      'createdById',
      'approvedById',
      'rejectedById',
      'submittedAt',
      'rejectedAt',
    ]) {
      expect(json).not.toHaveProperty(key);
    }
  });

  it('shows the approver and reject reason when present', () => {
    const json = toQuotation(
      fakeQuotationRow({
        status: 'REJECTED',
        approvedBy: { id: 'a1', name: 'Ann' },
        approvedAt: new Date('2026-12-12T01:02:03.000Z'),
        rejectReason: 'Wrong tax id',
      }),
    );
    expect(json.approvedBy).toEqual({ id: 'a1', name: 'Ann' });
    expect(json.approvedAt).toBe('2026-12-12T01:02:03.000Z');
    expect(json.rejectReason).toBe('Wrong tax id');
  });

  it('keeps the lines in the order given and formats each amount', () => {
    const base = fakeQuotationRow().items[0];
    const json = toQuotation(
      fakeQuotationRow({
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

describe('toQuotationListItem', () => {
  it('is the detail without items and the D22 invoice totals', () => {
    const row = fakeQuotationRow();
    const {
      items: _items,
      invoicedSubtotal: _invoiced,
      remainingSubtotal: _remaining,
      templateSnapshot: _snapshot,
      ...detailWithoutItems
    } = toQuotation(row);
    const item = toQuotationListItem(row);
    expect(item).toEqual(detailWithoutItems);
    for (const key of [
      'items',
      'invoicedSubtotal',
      'remainingSubtotal',
      'templateSnapshot',
    ]) {
      expect(item).not.toHaveProperty(key);
    }
  });
});
