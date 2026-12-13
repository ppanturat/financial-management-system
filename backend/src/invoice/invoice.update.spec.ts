import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ADMIN_ID,
  fakeInvoiceRow,
  INVOICE_ID,
  OTHER_USER_ID,
  QUOTATION_ID,
  USER_ID,
} from '../../test/invoice-fixtures.js';
import type { AuthUser } from '../auth/index.js';
import { Prisma } from '../generated/prisma/client.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import type { UpdateInvoiceDto } from './dto/update-invoice.dto.js';
import { InvoiceService } from './invoice.service.js';

const user: AuthUser = { id: USER_ID, role: 'USER' };
const admin: AuthUser = { id: ADMIN_ID, role: 'ADMIN' };

/** What `findForChange` reads: the owner, the status, the stored issue date and the quotation's id and subtotal. */
type Current = {
  number: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  createdById: string;
  issueDate: Date;
  quotation: { id: string; subtotal: Prisma.Decimal } | null;
};

const currentRow = (overrides: Partial<Current> = {}): Current => ({
  number: 'INV-20261211-0001',
  status: 'DRAFT',
  createdById: USER_ID,
  issueDate: new Date('2026-12-11T00:00:00.000Z'),
  quotation: { id: QUOTATION_ID, subtotal: new Prisma.Decimal('10000') },
  ...overrides,
});

/** A body that passes every rule: one line, 10000.00 + 7% VAT. */
const dto = (patch: Partial<UpdateInvoiceDto> = {}): UpdateInvoiceDto => ({
  customerName: 'ABC Co., Ltd.',
  dueDate: '2027-01-10',
  paymentTerms: 'Within 30 days',
  vatRate: '7.00',
  items: [
    { description: 'Website design', quantity: '1', unitPrice: '10000.00' },
  ],
  ...patch,
});

const lineOf = (unitPrice: string) => [
  { description: 'Part', quantity: '1', unitPrice },
];

/**
 * Records what the service asks Prisma to do, in order, instead of using a
 * database. `invoiced` is what the cap query finds (the subtotals of the
 * quotation's other invoices); null means none yet.
 */
function setup(
  options: {
    current?: Current | null;
    invoiced?: string | null;
    writeError?: unknown;
  } = {},
) {
  const current =
    options.current === undefined ? currentRow() : options.current;
  const order: string[] = [];
  const tx = {
    $queryRaw: vi.fn(async (..._args: unknown[]) => {
      order.push('lock quotation');
      return [{ id: QUOTATION_ID }];
    }),
    invoice: {
      findUnique: vi.fn(async (_args: unknown) => {
        order.push('read invoice');
        return current;
      }),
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
      update: vi.fn(async (_args: unknown) => {
        order.push('invoice.update');
        if (options.writeError) throw options.writeError;
        return fakeInvoiceRow();
      }),
      delete: vi.fn(async (_args: unknown) => {
        order.push('invoice.delete');
        if (options.writeError) throw options.writeError;
        return fakeInvoiceRow();
      }),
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
  };
  const realtime = {
    broadcast: vi.fn(async (_ownerId: string, _change: unknown) => {}),
  };
  const service = new InvoiceService(
    prisma as unknown as PrismaService,
    { notify: vi.fn() } as unknown as NotificationsService,
    realtime as unknown as RealtimeService,
  );
  return { service, realtime, prisma, tx, order };
}

const updateArgs = (tx: ReturnType<typeof setup>['tx']) =>
  tx.invoice.update.mock.calls[0][0] as {
    where: Record<string, unknown>;
    data: Record<string, any>;
  };

const noRow = () =>
  new Prisma.PrismaClientKnownRequestError('stub', {
    code: 'P2025',
    clientVersion: 'test',
  });

describe('InvoiceService.update, what is saved', () => {
  it('replaces the content and all lines, guarded to DRAFT or REJECTED in the write itself', async () => {
    const { service, tx } = setup();
    const res = await service.update(user, INVOICE_ID, dto());
    const { where, data } = updateArgs(tx);
    expect(res.id).toBe(INVOICE_ID);
    expect(where).toEqual({
      id: INVOICE_ID,
      status: { in: ['DRAFT', 'REJECTED'] },
    });
    expect(data.subtotal.toFixed(2)).toBe('10000.00');
    expect(data.total.toFixed(2)).toBe('10700.00');
    expect(data.items.deleteMany).toEqual({});
    expect(data.items.create).toHaveLength(1);
    expect(data).not.toHaveProperty('status');
    expect(data).not.toHaveProperty('number');
    expect(data).not.toHaveProperty('createdById');
  });

  it('keeps the stored issue date when the body has none', async () => {
    const { service, tx } = setup({
      current: currentRow({ issueDate: new Date('2026-12-01T00:00:00.000Z') }),
    });
    await service.update(user, INVOICE_ID, dto());
    expect(updateArgs(tx).data.issueDate.toISOString()).toBe(
      '2026-12-01T00:00:00.000Z',
    );
  });

  it('uses the issue date from the body when there is one', async () => {
    const { service, tx } = setup();
    await service.update(user, INVOICE_ID, dto({ issueDate: '2026-12-05' }));
    expect(updateArgs(tx).data.issueDate.toISOString()).toBe(
      '2026-12-05T00:00:00.000Z',
    );
  });

  it('writes an UPDATE row in the activity log', async () => {
    const { service, tx } = setup();
    await service.update(user, INVOICE_ID, dto());
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: USER_ID,
        action: 'UPDATE',
        docType: 'INVOICE',
        docId: INVOICE_ID,
        details: { number: 'INV-20261211-0001' },
      },
    });
  });

  it('can edit a REJECTED invoice', async () => {
    const { service, tx } = setup({
      current: currentRow({ status: 'REJECTED' }),
    });
    await service.update(user, INVOICE_ID, dto());
    expect(tx.invoice.update).toHaveBeenCalledTimes(1);
  });
});

describe('InvoiceService.update, who and which status', () => {
  it('answers 404 when the invoice does not exist, and writes nothing', async () => {
    const { service, tx } = setup({ current: null });
    await expect(service.update(user, INVOICE_ID, dto())).rejects.toThrow(
      NotFoundException,
    );
    expect(tx.invoice.update).not.toHaveBeenCalled();
  });

  it('answers 403 for another user, and for an Admin too', async () => {
    const { service, tx } = setup({
      current: currentRow({ createdById: OTHER_USER_ID }),
    });
    await expect(service.update(user, INVOICE_ID, dto())).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.update(admin, INVOICE_ID, dto())).rejects.toThrow(
      ForbiddenException,
    );
    expect(tx.invoice.update).not.toHaveBeenCalled();
  });

  it('checks the owner before the status, so a stranger learns nothing about it', async () => {
    const { service } = setup({
      current: currentRow({ createdById: OTHER_USER_ID, status: 'SUBMITTED' }),
    });
    await expect(service.update(user, INVOICE_ID, dto())).rejects.toThrow(
      ForbiddenException,
    );
  });

  it.each(['SUBMITTED', 'APPROVED'] as const)(
    'answers 409 for a %s invoice, before any cap query or write',
    async (status) => {
      const { service, tx } = setup({ current: currentRow({ status }) });
      await expect(service.update(user, INVOICE_ID, dto())).rejects.toThrow(
        ConflictException,
      );
      expect(tx.$queryRaw).not.toHaveBeenCalled();
      expect(tx.invoice.update).not.toHaveBeenCalled();
    },
  );

  it('answers 409 when the status changed between our read and our write (P2025)', async () => {
    const { service } = setup({ writeError: noRow() });
    const call = service.update(user, INVOICE_ID, dto());
    await expect(call).rejects.toThrow(ConflictException);
    await expect(call).rejects.toThrow('changed status meanwhile');
  });

  it('lets other database errors through untouched', async () => {
    const boom = new Error('connection lost');
    const { service } = setup({ writeError: boom });
    await expect(service.update(user, INVOICE_ID, dto())).rejects.toBe(boom);
  });
});

describe('InvoiceService.update, dates and amounts (400, no transaction)', () => {
  it('rejects a due date before the issue date in the body', async () => {
    const { service, prisma } = setup();
    await expect(
      service.update(
        user,
        INVOICE_ID,
        dto({ issueDate: '2026-12-11', dueDate: '2026-12-10' }),
      ),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a due date before the stored issue date when the body has no issue date, and writes nothing', async () => {
    const { service, tx } = setup();
    await expect(
      service.update(user, INVOICE_ID, dto({ dueDate: '2026-12-10' })),
    ).rejects.toThrow(BadRequestException);
    expect(tx.invoice.update).not.toHaveBeenCalled();
  });

  it('rejects amounts that would overflow the database column', async () => {
    const { service, prisma } = setup();
    await expect(
      service.update(
        user,
        INVOICE_ID,
        dto({
          items: [
            { description: 'x', quantity: '9999999999.99', unitPrice: '2' },
          ],
        }),
      ),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('answers 400 when every line totals 0 (D27), without a transaction', async () => {
    const { service, prisma } = setup();
    await expect(
      service.update(
        user,
        INVOICE_ID,
        dto({
          items: [
            { description: 'Free setup', quantity: '1', unitPrice: '0' },
            { description: 'Free support', quantity: '2', unitPrice: '0.00' },
          ],
        }),
      ),
    ).rejects.toThrow('The subtotal must be above 0.00');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('InvoiceService.update, the D22 cap', () => {
  it('reads, locks the quotation, re-sums the others, and only then writes', async () => {
    const { service, order } = setup({ invoiced: '5000' });
    await service.update(user, INVOICE_ID, dto({ items: lineOf('4000.00') }));
    expect(order).toEqual([
      'read invoice',
      'lock quotation',
      'sum invoices',
      'invoice.update',
      'activityLog.create',
    ]);
  });

  it('leaves this invoice out of the sum and ignores REJECTED ones', async () => {
    const { service, tx } = setup();
    await service.update(user, INVOICE_ID, dto());
    expect(tx.invoice.aggregate.mock.calls[0][0]).toMatchObject({
      where: {
        quotationId: QUOTATION_ID,
        status: { not: 'REJECTED' },
        id: { not: INVOICE_ID },
      },
    });
  });

  it('allows an edit that lands exactly on the quotation subtotal', async () => {
    const { service, tx } = setup({ invoiced: '6000.00' });
    await service.update(user, INVOICE_ID, dto({ items: lineOf('4000.00') }));
    expect(tx.invoice.update).toHaveBeenCalledTimes(1);
  });

  it('answers 409 with what is left when the edit goes over, and writes nothing', async () => {
    const { service, tx } = setup({ invoiced: '6000.01' });
    const call = service.update(
      user,
      INVOICE_ID,
      dto({ items: lineOf('4000.00') }),
    );
    await expect(call).rejects.toThrow(ConflictException);
    await expect(call).rejects.toThrow(
      'Only 3999.99 of the quotation subtotal',
    );
    expect(tx.invoice.update).not.toHaveBeenCalled();
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it('also checks the cap when the invoice is REJECTED (decision: every PUT)', async () => {
    const { service, tx } = setup({
      current: currentRow({ status: 'REJECTED' }),
      invoiced: '6000.01',
    });
    await expect(
      service.update(user, INVOICE_ID, dto({ items: lineOf('4000.00') })),
    ).rejects.toThrow(ConflictException);
    expect(tx.invoice.update).not.toHaveBeenCalled();
  });

  it('asks Prisma for the quotation id and subtotal together with the invoice, or the cap would be skipped silently', async () => {
    const { service, tx } = setup();
    await service.update(user, INVOICE_ID, dto());
    expect(tx.invoice.findUnique.mock.calls[0][0]).toMatchObject({
      where: { id: INVOICE_ID },
      select: { quotation: { select: { id: true, subtotal: true } } },
    });
  });

  it('skips the lock and the sum for an invoice that has no quotation', async () => {
    const { service, tx } = setup({ current: currentRow({ quotation: null }) });
    await service.update(user, INVOICE_ID, dto());
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.invoice.aggregate).not.toHaveBeenCalled();
    expect(tx.invoice.update).toHaveBeenCalledTimes(1);
  });
});

describe('InvoiceService.remove', () => {
  it('deletes the invoice, guarded to DRAFT or REJECTED, and logs a DELETE', async () => {
    const { service, tx, order } = setup();
    await expect(service.remove(user, INVOICE_ID)).resolves.toBeUndefined();
    expect(tx.invoice.delete).toHaveBeenCalledWith({
      where: { id: INVOICE_ID, status: { in: ['DRAFT', 'REJECTED'] } },
    });
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: USER_ID,
        action: 'DELETE',
        docType: 'INVOICE',
        docId: INVOICE_ID,
        details: { number: 'INV-20261211-0001' },
      },
    });
    expect(order).toEqual([
      'read invoice',
      'invoice.delete',
      'activityLog.create',
    ]);
  });

  it('can delete a REJECTED invoice', async () => {
    const { service, tx } = setup({
      current: currentRow({ status: 'REJECTED' }),
    });
    await service.remove(user, INVOICE_ID);
    expect(tx.invoice.delete).toHaveBeenCalledTimes(1);
  });

  it('never touches the cap: deleting can only free room', async () => {
    const { service, tx } = setup();
    await service.remove(user, INVOICE_ID);
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.invoice.aggregate).not.toHaveBeenCalled();
  });

  it('answers 404 for a missing invoice', async () => {
    const { service, tx } = setup({ current: null });
    await expect(service.remove(user, INVOICE_ID)).rejects.toThrow(
      NotFoundException,
    );
    expect(tx.invoice.delete).not.toHaveBeenCalled();
  });

  it('answers 403 for another user and for an Admin, checking the owner before the status', async () => {
    const { service, tx } = setup({
      current: currentRow({ createdById: OTHER_USER_ID, status: 'APPROVED' }),
    });
    await expect(service.remove(user, INVOICE_ID)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.remove(admin, INVOICE_ID)).rejects.toThrow(
      ForbiddenException,
    );
    expect(tx.invoice.delete).not.toHaveBeenCalled();
  });

  it.each(['SUBMITTED', 'APPROVED'] as const)(
    'answers 409 for a %s invoice',
    async (status) => {
      const { service, tx } = setup({ current: currentRow({ status }) });
      await expect(service.remove(user, INVOICE_ID)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.invoice.delete).not.toHaveBeenCalled();
    },
  );

  it('answers 409 when the status changed between our read and our delete (P2025)', async () => {
    const { service } = setup({ writeError: noRow() });
    await expect(service.remove(user, INVOICE_ID)).rejects.toThrow(
      ConflictException,
    );
  });
});
