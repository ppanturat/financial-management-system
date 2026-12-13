import { ADMIN_ID, INVOICE_ID, USER_ID } from '../../test/invoice-fixtures.js';
import { fakeReceiptRow, RECEIPT_ID } from '../../test/receipt-fixtures.js';
import { Prisma } from '../generated/prisma/client.js';
import { toReceipt } from './receipt.mapper.js';

describe('toReceipt', () => {
  it('maps a row to the receipt JSON: 2-decimal amount, YYYY-MM-DD dates, ISO timestamps', () => {
    expect(toReceipt(fakeReceiptRow())).toEqual({
      id: RECEIPT_ID,
      number: 'RC-20261212-0001',
      status: 'DRAFT',
      invoiceId: INVOICE_ID,
      invoiceNumber: 'INV-20261211-0001',
      customerName: 'ABC Co., Ltd.',
      customerAddress: '123 Road, Bangkok',
      customerContact: null,
      customerTaxId: null,
      receiptDate: '2026-12-12',
      paymentDate: '2026-12-11',
      amount: '1000.00',
      paymentMethod: 'BANK_TRANSFER',
      transactionRef: 'TX123',
      receivedBy: null,
      createdBy: { id: USER_ID, name: 'Somchai' },
      approvedBy: null,
      approvedAt: null,
      rejectReason: null,
      templateSnapshot: null,
      createdAt: '2026-12-12T05:00:00.000Z',
      updatedAt: '2026-12-12T05:00:00.000Z',
    });
  });

  it('keeps cents exactly and shows the approver', () => {
    const json = toReceipt(
      fakeReceiptRow({
        amount: new Prisma.Decimal('0.1').plus('0.2'),
        status: 'APPROVED',
        approvedBy: { id: ADMIN_ID, name: 'Admin' },
        approvedAt: new Date('2026-12-12T06:00:00.000Z'),
      }),
    );
    expect(json.amount).toBe('0.30');
    expect(json.approvedBy).toEqual({ id: ADMIN_ID, name: 'Admin' });
    expect(json.approvedAt).toBe('2026-12-12T06:00:00.000Z');
  });

  it('does not leak database-only fields', () => {
    const json = toReceipt(fakeReceiptRow());
    for (const key of [
      'createdById',
      'approvedById',
      'rejectedById',
      'submittedAt',
      'invoice',
    ]) {
      expect(json).not.toHaveProperty(key);
    }
  });
});
