import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ADMIN_ID,
  fakeInvoiceRow,
  fakeQuotationRow,
  INVOICE_ID,
  OTHER_USER_ID,
  QUOTATION_ID,
  USER_ID,
  type QuotationRow,
} from '../../test/invoice-fixtures.js';
import type { AuthUser } from '../auth/index.js';
import { Prisma } from '../generated/prisma/client.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import { assertWithinQuotationCap, InvoiceService } from './invoice.service.js';

const user: AuthUser = { id: USER_ID, role: 'USER' };
const admin: AuthUser = { id: ADMIN_ID, role: 'ADMIN' };
// 05:00 UTC on 11 Dec is midday in Bangkok, the same calendar day.
const NOW = new Date('2026-12-11T05:00:00Z');

/**
 * Records what the service asks Prisma to do, in order, instead of using a
 * database. `invoiced` is what the cap query finds (the subtotals already
 * invoiced for this quotation); null means no invoices yet.
 */
function setup(
  options: { quotation?: QuotationRow | null; invoiced?: string | null } = {},
) {
  const quotation =
    options.quotation === undefined ? fakeQuotationRow() : options.quotation;
  const order: string[] = [];
  const lockArgs: unknown[][] = [];
  const tx = {
    $queryRaw: vi.fn(async (...args: unknown[]) => {
      const sql = (args[0] as readonly string[]).join('?');
      if (sql.includes('FOR UPDATE')) {
        order.push('lock quotation');
        lockArgs.push(args);
        return [{ id: QUOTATION_ID }];
      }
      order.push('nextNumber');
      return [{ last_number: 1 }];
    }),
    invoice: {
      aggregate: vi.fn(async (_args: unknown) => {
        order.push('sum invoices');
        return {
          _sum: {
            subtotal:
              options.invoiced == null
                ? null
                : new Prisma.Decimal(options.invoiced),
          },
        };
      }),
      create: vi.fn(
        async (args: {
          data: { number: string; createdById: string; quotationId: string };
        }) => {
          order.push('invoice.create');
          return fakeInvoiceRow({
            number: args.data.number,
            createdById: args.data.createdById,
            quotationId: args.data.quotationId,
          });
        },
      ),
    },
    activityLog: {
      create: vi.fn(async (_args: unknown) => {
        order.push('activityLog.create');
      }),
    },
  };
  const prisma = {
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
    quotation: { findUnique: vi.fn(async (_args: unknown) => quotation) },
  };
  const realtime = {
    broadcast: vi.fn(async (_ownerId: string, _change: unknown) => {}),
  };
  const service = new InvoiceService(
    prisma as unknown as PrismaService,
    { notify: vi.fn() } as unknown as NotificationsService,
    realtime as unknown as RealtimeService,
  );
  return { service, realtime, prisma, tx, order, lockArgs };
}

const createdData = (tx: ReturnType<typeof setup>['tx']) =>
  tx.invoice.create.mock.calls[0][0].data as Record<string, any>;

describe('InvoiceService.createFromQuotation, who and what', () => {
  it('answers 404 when the quotation does not exist, and starts no transaction', async () => {
    const { service, prisma } = setup({ quotation: null });
    await expect(
      service.createFromQuotation(user, QUOTATION_ID, {}, NOW),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('answers 403 for another user’s quotation', async () => {
    const { service, prisma } = setup({
      quotation: fakeQuotationRow({ createdById: OTHER_USER_ID }),
    });
    await expect(
      service.createFromQuotation(user, QUOTATION_ID, {}, NOW),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('checks the owner before the status, so a stranger learns nothing about it', async () => {
    const { service } = setup({
      quotation: fakeQuotationRow({
        createdById: OTHER_USER_ID,
        status: 'DRAFT',
      }),
    });
    await expect(
      service.createFromQuotation(user, QUOTATION_ID, {}, NOW),
    ).rejects.toThrow(ForbiddenException);
  });

  it.each(['DRAFT', 'SUBMITTED', 'REJECTED'] as const)(
    'answers 409 for a %s quotation, and starts no transaction',
    async (status) => {
      const { service, prisma } = setup({
        quotation: fakeQuotationRow({ status }),
      });
      await expect(
        service.createFromQuotation(user, QUOTATION_ID, {}, NOW),
      ).rejects.toThrow(ConflictException);
      await expect(
        service.createFromQuotation(user, QUOTATION_ID, {}, NOW),
      ).rejects.toThrow(`this one is ${status}`);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('lets an Admin convert a user’s quotation; the invoice stays the owner’s and the log names the Admin', async () => {
    const { service, tx } = setup();
    await service.createFromQuotation(admin, QUOTATION_ID, {}, NOW);
    expect(createdData(tx).createdById).toBe(USER_ID);
    expect(tx.activityLog.create.mock.calls[0][0]).toMatchObject({
      data: { actorId: ADMIN_ID },
    });
  });

  it('answers 400 and starts no transaction when the percent rounds to nothing', async () => {
    const { service, prisma } = setup({
      quotation: fakeQuotationRow({ subtotal: new Prisma.Decimal('10') }),
    });
    await expect(
      service.createFromQuotation(user, QUOTATION_ID, { percent: '0.01' }, NOW),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('InvoiceService.createFromQuotation, what is saved', () => {
  it('locks, sums, numbers, inserts and logs in one transaction, in that order', async () => {
    const { service, prisma, order } = setup();
    await service.createFromQuotation(user, QUOTATION_ID, {}, NOW);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'lock quotation',
      'sum invoices',
      'nextNumber',
      'invoice.create',
      'activityLog.create',
    ]);
  });

  it('locks the row of this quotation', async () => {
    const { service, lockArgs } = setup();
    await service.createFromQuotation(user, QUOTATION_ID, {}, NOW);
    expect(lockArgs[0]).toContain(QUOTATION_ID);
  });

  it('copies customer, lines and stored amounts, links the quotation and leaves notes empty', async () => {
    const { service, tx } = setup();
    await service.createFromQuotation(user, QUOTATION_ID, {}, NOW);
    const data = createdData(tx);
    expect(data).toMatchObject({
      quotationId: QUOTATION_ID,
      customerName: 'ABC Co., Ltd.',
      customerAddress: '123 Road, Bangkok',
      customerContact: 'abc@example.com',
      customerTaxId: '0105500000000',
      notes: null,
      createdById: USER_ID,
    });
    expect(data).not.toHaveProperty('status');
    expect(data.subtotal.toFixed(2)).toBe('10000.00');
    expect(data.vatRate.toFixed(2)).toBe('7.00');
    expect(data.vatAmount.toFixed(2)).toBe('700.00');
    expect(data.total.toFixed(2)).toBe('10700.00');
    expect(
      data.items.create.map((l: any) => [
        l.lineNo,
        l.description,
        l.lineTotal.toFixed(2),
      ]),
    ).toEqual([[1, 'Website design', '10000.00']]);
  });

  it('issues today (Bangkok), due 30 days later, with the default payment terms', async () => {
    const { service, tx } = setup();
    await service.createFromQuotation(user, QUOTATION_ID, {}, NOW);
    const data = createdData(tx);
    expect(data.issueDate.toISOString()).toBe('2026-12-11T00:00:00.000Z');
    expect(data.dueDate.toISOString()).toBe('2027-01-10T00:00:00.000Z');
    expect(data.paymentTerms).toBe('Within 30 days');
  });

  it('uses the Bangkok day, not the UTC day, for the dates and the number', async () => {
    const { service, tx } = setup();
    // 17:30 UTC on 10 Dec is 00:30 on 11 Dec in Bangkok.
    await service.createFromQuotation(
      user,
      QUOTATION_ID,
      {},
      new Date('2026-12-10T17:30:00Z'),
    );
    expect(createdData(tx).issueDate.toISOString()).toBe(
      '2026-12-11T00:00:00.000Z',
    );
  });

  it('with a percent, saves one summary line at that share', async () => {
    const { service, tx } = setup();
    await service.createFromQuotation(
      user,
      QUOTATION_ID,
      { percent: '40.00' },
      NOW,
    );
    const data = createdData(tx);
    expect(data.subtotal.toFixed(2)).toBe('4000.00');
    expect(data.vatAmount.toFixed(2)).toBe('280.00');
    expect(data.total.toFixed(2)).toBe('4280.00');
    expect(
      data.items.create.map((l: any) => [l.lineNo, l.description]),
    ).toEqual([[1, '40.00% of quotation Q-20261210-0001']]);
  });

  it('writes a CREATE log with the invoice number, the quotation and the percent', async () => {
    const { service, tx } = setup();
    await service.createFromQuotation(
      user,
      QUOTATION_ID,
      { percent: '40' },
      NOW,
    );
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: USER_ID,
        action: 'CREATE',
        docType: 'INVOICE',
        docId: INVOICE_ID,
        details: {
          number: expect.stringMatching(/^INV-\d{8}-\d{4}$/),
          quotationId: QUOTATION_ID,
          quotationNumber: 'Q-20261210-0001',
          percent: '40.00',
        },
      },
    });
  });

  it('returns the detail JSON of the saved invoice, with the quotation link', async () => {
    const { service } = setup();
    const result = await service.createFromQuotation(
      user,
      QUOTATION_ID,
      {},
      NOW,
    );
    expect(result).toMatchObject({
      id: INVOICE_ID,
      status: 'DRAFT',
      quotationId: QUOTATION_ID,
      number: expect.stringMatching(/^INV-\d{8}-\d{4}$/),
    });
  });
});

describe('InvoiceService.createFromQuotation, the cap (D22)', () => {
  it('sums the quotation’s invoices that are not REJECTED', async () => {
    const { service, tx } = setup();
    await service.createFromQuotation(user, QUOTATION_ID, {}, NOW);
    expect(tx.invoice.aggregate.mock.calls[0][0]).toEqual({
      where: { quotationId: QUOTATION_ID, status: { not: 'REJECTED' } },
      _sum: { subtotal: true },
    });
  });

  it('allows an invoice that uses exactly what is left', async () => {
    const { service, tx } = setup({ invoiced: '6000.00' });
    await service.createFromQuotation(
      user,
      QUOTATION_ID,
      { percent: '40' },
      NOW,
    );
    expect(tx.invoice.create).toHaveBeenCalledTimes(1);
  });

  it('answers 409 for one satang over, says what is left, and takes no number', async () => {
    const { service, tx, order } = setup({ invoiced: '6000.01' });
    const call = service.createFromQuotation(
      user,
      QUOTATION_ID,
      { percent: '40' },
      NOW,
    );
    await expect(call).rejects.toThrow(ConflictException);
    await expect(call).rejects.toThrow(/Only 3999\.99 .* left to invoice/);
    expect(tx.invoice.create).not.toHaveBeenCalled();
    expect(order).not.toContain('nextNumber');
  });

  it('refuses a full copy once part of the quotation is invoiced', async () => {
    const { service, tx } = setup({ invoiced: '4000.00' });
    await expect(
      service.createFromQuotation(user, QUOTATION_ID, {}, NOW),
    ).rejects.toThrow(ConflictException);
    expect(tx.invoice.create).not.toHaveBeenCalled();
  });
});

describe('assertWithinQuotationCap', () => {
  const quotation = { id: QUOTATION_ID, subtotal: new Prisma.Decimal('100') };
  const dec = (value: string) => new Prisma.Decimal(value);
  const txWith = (invoiced: string | null) => {
    const tx = {
      $queryRaw: vi.fn(async (..._args: unknown[]) => []),
      invoice: {
        aggregate: vi.fn(async (_args: unknown) => ({
          _sum: { subtotal: invoiced === null ? null : dec(invoiced) },
        })),
      },
    };
    return {
      tx,
      call: (newSubtotal: string, exclude?: string) =>
        assertWithinQuotationCap(
          tx as unknown as Parameters<typeof assertWithinQuotationCap>[0],
          quotation,
          dec(newSubtotal),
          exclude,
        ),
    };
  };

  it('passes when nothing is invoiced yet and the invoice fits', async () => {
    await expect(txWith(null).call('100.00')).resolves.toBeUndefined();
  });

  it('leaves out the invoice being edited from the sum', async () => {
    const { tx, call } = txWith('40.00');
    await call('60.00', INVOICE_ID);
    expect(tx.invoice.aggregate.mock.calls[0][0]).toMatchObject({
      where: {
        quotationId: QUOTATION_ID,
        status: { not: 'REJECTED' },
        id: { not: INVOICE_ID },
      },
    });
  });

  it('shows 0.00 left, never a negative number', async () => {
    await expect(txWith('120.00').call('1.00')).rejects.toThrow(
      /Only 0\.00 .* left to invoice/,
    );
  });

  it('locks the quotation row before it reads the sum', async () => {
    const { tx, call } = txWith(null);
    await call('1.00');
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.invoice.aggregate.mock.invocationCallOrder[0],
    );
  });
});

describe('InvoiceService.createFromQuotation, realtime (D18)', () => {
  it('broadcasts the new DRAFT to the quotation owner, not to the admin who made it', async () => {
    const { service, realtime } = setup({
      quotation: fakeQuotationRow({ createdById: OTHER_USER_ID }),
    });
    const json = await service.createFromQuotation(
      admin,
      QUOTATION_ID,
      {},
      NOW,
    );
    await vi.waitFor(() =>
      expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(
        OTHER_USER_ID,
        { docType: 'INVOICE', id: json.id, status: 'DRAFT' },
      ),
    );
  });
});
