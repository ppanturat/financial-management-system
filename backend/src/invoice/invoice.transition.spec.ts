import {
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
import { Prisma, type DocStatus } from '../generated/prisma/client.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { resolveTemplateConfig } from '../settings/template-config.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import { InvoiceService } from './invoice.service.js';

const waitUntil = vi.hoisted(() => vi.fn());
vi.mock('@vercel/functions', () => ({ waitUntil }));

const user: AuthUser = { id: USER_ID, role: 'USER' };
const admin: AuthUser = { id: ADMIN_ID, role: 'ADMIN' };
const NOW = new Date('2026-12-11T05:00:00.000Z');
const NUMBER = 'INV-20261211-0001';

/** What the first read returns: number, status, owner and the quotation's id and subtotal. */
type Current = {
  number: string;
  status: DocStatus;
  createdById: string;
  quotation: { id: string; subtotal: Prisma.Decimal } | null;
};

const stored = (patch: Partial<Current> = {}): Current => ({
  number: NUMBER,
  status: 'DRAFT',
  createdById: USER_ID,
  quotation: { id: QUOTATION_ID, subtotal: new Prisma.Decimal('10000') },
  ...patch,
});

/**
 * Records what the service asks Prisma to do, in order, instead of using a
 * database. `subtotal` is what a re-read of the invoice returns after the lock;
 * `invoiced` is what the cap query finds (the quotation's other invoices).
 */
/** The company template stored when the document is approved (D29). */
const STORED_TEMPLATE = {
  accentColor: '#1A237E',
  titles: { invoice: 'TAX INVOICE' },
  terms: 'Pay in 15 days',
};

/** The `data` of the first updateMany call (the status move). */
const dataOf = (fn: { mock: { calls: unknown[][] } }) =>
  (fn.mock.calls[0][0] as { data: Record<string, unknown> }).data;

function setup(
  options: {
    current?: Current;
    subtotal?: string;
    invoiced?: string | null;
  } = {},
) {
  const order: string[] = [];
  const tx = {
    companySettings: {
      findUnique: vi.fn(async (_args: unknown) => {
        order.push('companySettings.findUnique');
        return { templateConfig: STORED_TEMPLATE };
      }),
    },
    $queryRaw: vi.fn(async (..._args: unknown[]) => {
      order.push('lock quotation');
      return [{ id: QUOTATION_ID }];
    }),
    invoice: {
      findUnique: vi.fn(async (_args: unknown): Promise<unknown> => {
        order.push('read invoice');
        return options.current ?? stored();
      }),
      findUniqueOrThrow: vi.fn(async (args: { select?: unknown }) => {
        if (args.select) {
          order.push('re-read subtotal');
          return { subtotal: new Prisma.Decimal(options.subtotal ?? '4000') };
        }
        order.push('read detail');
        return fakeInvoiceRow({ status: 'SUBMITTED' });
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
      updateMany: vi.fn(async (_args: unknown): Promise<{ count: number }> => {
        order.push('invoice.updateMany');
        return { count: 1 };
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
  const after = vi.fn(async () => {});
  const notifications = {
    notify: vi.fn(async (_tx: unknown, _event: unknown) => {
      order.push('notify');
      return after;
    }),
  };
  const realtime = {
    broadcast: vi.fn(async (_ownerId: string, _change: unknown) => {}),
  };
  const service = new InvoiceService(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    realtime as unknown as RealtimeService,
  );
  return { service, realtime, prisma, tx, order, after, notifications };
}

type Setup = ReturnType<typeof setup>;

const call = (
  service: InvoiceService,
  action: 'submit' | 'approve' | 'reject',
  who: AuthUser,
) =>
  action === 'reject'
    ? service.reject(who, INVOICE_ID, 'x', NOW)
    : service[action](who, INVOICE_ID, NOW);

const nothingWritten = ({ tx, notifications }: Setup) => {
  expect(tx.invoice.updateMany).not.toHaveBeenCalled();
  expect(tx.activityLog.create).not.toHaveBeenCalled();
  expect(notifications.notify).not.toHaveBeenCalled();
  expect(waitUntil).not.toHaveBeenCalled();
};

describe('InvoiceService.submit / approve / reject, what is saved', () => {
  beforeEach(() => waitUntil.mockClear());

  it('submit from DRAFT: read, conditional update, log, notify, re-read; no lock and no sum', async () => {
    const { service, prisma, order } = setup();
    await service.submit(user, INVOICE_ID, NOW);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'read invoice',
      'invoice.updateMany',
      'activityLog.create',
      'notify',
      'read detail',
    ]);
  });

  it('the first read asks for the quotation id and subtotal, or the cap would be skipped silently', async () => {
    const { service, tx } = setup();
    await service.submit(user, INVOICE_ID, NOW);
    expect(tx.invoice.findUnique.mock.calls[0][0]).toMatchObject({
      where: { id: INVOICE_ID },
      select: {
        number: true,
        status: true,
        createdById: true,
        quotation: { select: { id: true, subtotal: true } },
      },
    });
  });

  it('submit: moves DRAFT or REJECTED to SUBMITTED and clears the reject fields', async () => {
    for (const status of ['DRAFT', 'REJECTED'] as const) {
      const { service, tx } = setup();
      tx.invoice.findUnique.mockResolvedValueOnce(stored({ status }));
      await service.submit(user, INVOICE_ID, NOW);
      expect(tx.invoice.updateMany).toHaveBeenCalledWith({
        where: { id: INVOICE_ID, status: { in: ['DRAFT', 'REJECTED'] } },
        data: {
          status: 'SUBMITTED',
          submittedAt: NOW,
          rejectedById: null,
          rejectedAt: null,
          rejectReason: null,
        },
      });
    }
  });

  it('submit: writes a SUBMIT log and notifies the admins with the SUBMITTED event', async () => {
    const { service, tx, notifications } = setup();
    tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'REJECTED', quotation: null }),
    );
    await service.submit(user, INVOICE_ID, NOW);
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: USER_ID,
        action: 'SUBMIT',
        docType: 'INVOICE',
        docId: INVOICE_ID,
        details: { from: 'REJECTED', to: 'SUBMITTED', number: NUMBER },
      },
    });
    expect(notifications.notify).toHaveBeenCalledWith(tx, {
      action: 'SUBMITTED',
      docType: 'INVOICE',
      docId: INVOICE_ID,
      docNumber: NUMBER,
      actorId: USER_ID,
      ownerId: USER_ID,
    });
  });

  it('approve: SUBMITTED -> APPROVED with approver, log and owner notification', async () => {
    const { service, tx, notifications } = setup();
    tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    await service.approve(admin, INVOICE_ID, NOW);
    expect(tx.invoice.updateMany).toHaveBeenCalledWith({
      where: { id: INVOICE_ID, status: { in: ['SUBMITTED'] } },
      data: {
        status: 'APPROVED',
        approvedById: ADMIN_ID,
        approvedAt: NOW,
        // D29: the complete current company template, read inside the same transaction.
        templateSnapshot: resolveTemplateConfig(STORED_TEMPLATE),
      },
    });
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: ADMIN_ID,
        action: 'APPROVE',
        docType: 'INVOICE',
        docId: INVOICE_ID,
        details: { from: 'SUBMITTED', to: 'APPROVED', number: NUMBER },
      },
    });
    expect(notifications.notify).toHaveBeenCalledWith(tx, {
      action: 'APPROVED',
      docType: 'INVOICE',
      docId: INVOICE_ID,
      docNumber: NUMBER,
      actorId: ADMIN_ID,
      ownerId: USER_ID,
    });
  });

  it('approve: an admin may approve their own invoice (D8)', async () => {
    const { service, tx, notifications } = setup();
    tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED', createdById: ADMIN_ID }),
    );
    await expect(
      service.approve(admin, INVOICE_ID, NOW),
    ).resolves.toBeDefined();
    expect(notifications.notify).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ ownerId: ADMIN_ID }),
    );
  });

  it('reject: SUBMITTED -> REJECTED with the reason in the data, log and notification', async () => {
    const { service, tx, notifications } = setup();
    tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    await service.reject(admin, INVOICE_ID, 'Wrong price', NOW);
    expect(tx.invoice.updateMany).toHaveBeenCalledWith({
      where: { id: INVOICE_ID, status: { in: ['SUBMITTED'] } },
      data: {
        status: 'REJECTED',
        rejectedById: ADMIN_ID,
        rejectedAt: NOW,
        rejectReason: 'Wrong price',
      },
    });
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: ADMIN_ID,
        action: 'REJECT',
        docType: 'INVOICE',
        docId: INVOICE_ID,
        details: {
          from: 'SUBMITTED',
          to: 'REJECTED',
          number: NUMBER,
          reason: 'Wrong price',
        },
      },
    });
    expect(notifications.notify).toHaveBeenCalledWith(tx, {
      action: 'REJECTED',
      docType: 'INVOICE',
      docId: INVOICE_ID,
      docNumber: NUMBER,
      actorId: ADMIN_ID,
      ownerId: USER_ID,
      reason: 'Wrong price',
    });
  });

  it('returns the full detail read inside the transaction', async () => {
    const { service, tx } = setup();
    const json = await service.submit(user, INVOICE_ID, NOW);
    expect(tx.invoice.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id: INVOICE_ID },
      include: expect.objectContaining({ items: expect.anything() }),
    });
    expect(json).toMatchObject({ id: INVOICE_ID, status: 'SUBMITTED' });
    expect(json.items).toHaveLength(1);
  });

  it('passes the after-commit function to waitUntil, once the transaction is over', async () => {
    const { service, after } = setup();
    await service.submit(user, INVOICE_ID, NOW);
    expect(waitUntil).toHaveBeenCalledTimes(2);
    await waitUntil.mock.calls[0][0];
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('a failing after-commit send does not fail the request', async () => {
    const { service, after } = setup();
    after.mockRejectedValueOnce(new Error('SMTP down'));
    await expect(service.submit(user, INVOICE_ID, NOW)).resolves.toBeDefined();
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined();
  });
});

describe('InvoiceService.submit, the D22 cap on resubmit', () => {
  beforeEach(() => waitUntil.mockClear());

  const rejected = (s: Setup) =>
    s.tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'REJECTED' }),
    );

  it('locks the quotation, re-reads the subtotal, sums the others, and only then writes', async () => {
    const s = setup({
      current: stored({ status: 'REJECTED' }),
      subtotal: '4000',
      invoiced: '5000',
    });
    await s.service.submit(user, INVOICE_ID, NOW);
    expect(s.order).toEqual([
      'read invoice',
      'lock quotation',
      're-read subtotal',
      'lock quotation',
      'sum invoices',
      'invoice.updateMany',
      'activityLog.create',
      'notify',
      'read detail',
    ]);
  });

  it('re-reads the subtotal of this invoice, after the lock', async () => {
    const s = setup();
    rejected(s);
    await s.service.submit(user, INVOICE_ID, NOW);
    expect(s.tx.invoice.findUniqueOrThrow.mock.calls[0][0]).toEqual({
      where: { id: INVOICE_ID },
      select: { subtotal: true },
    });
  });

  it('checks the re-read subtotal, not an older one', async () => {
    // 6000 already invoiced + 4000.01 fresh is over 10000; a stale 4000 would pass.
    const s = setup({ subtotal: '4000.01', invoiced: '6000' });
    rejected(s);
    await expect(s.service.submit(user, INVOICE_ID, NOW)).rejects.toThrow(
      ConflictException,
    );
    nothingWritten(s);
  });

  it('leaves this invoice out of the sum and ignores REJECTED ones', async () => {
    const s = setup();
    rejected(s);
    await s.service.submit(user, INVOICE_ID, NOW);
    expect(s.tx.invoice.aggregate.mock.calls[0][0]).toMatchObject({
      where: {
        quotationId: QUOTATION_ID,
        status: { not: 'REJECTED' },
        id: { not: INVOICE_ID },
      },
    });
  });

  it('allows a resubmit that lands exactly on the quotation subtotal', async () => {
    const s = setup({ subtotal: '4000.00', invoiced: '6000.00' });
    rejected(s);
    await s.service.submit(user, INVOICE_ID, NOW);
    expect(s.tx.invoice.updateMany).toHaveBeenCalledTimes(1);
  });

  it('answers 409 with what is left when it goes over, and writes nothing', async () => {
    const s = setup({ subtotal: '4000.00', invoiced: '6000.01' });
    rejected(s);
    const result = s.service.submit(user, INVOICE_ID, NOW);
    await expect(result).rejects.toThrow(ConflictException);
    await expect(result).rejects.toThrow(
      'Only 3999.99 of the quotation subtotal',
    );
    nothingWritten(s);
  });

  it('checks the cap before the status write', async () => {
    const s = setup({
      current: stored({ status: 'REJECTED' }),
      subtotal: '4000.00',
      invoiced: '6000.01',
    });
    await s.service.submit(user, INVOICE_ID, NOW).catch(() => undefined);
    expect(s.order).toEqual([
      'read invoice',
      'lock quotation',
      're-read subtotal',
      'lock quotation',
      'sum invoices',
    ]);
  });

  it('skips the lock and the sum for a REJECTED invoice with no quotation', async () => {
    const s = setup();
    s.tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'REJECTED', quotation: null }),
    );
    await s.service.submit(user, INVOICE_ID, NOW);
    expect(s.tx.$queryRaw).not.toHaveBeenCalled();
    expect(s.tx.invoice.aggregate).not.toHaveBeenCalled();
    expect(s.tx.invoice.updateMany).toHaveBeenCalledTimes(1);
  });

  it('skips the lock and the sum for a DRAFT, which already counts', async () => {
    // Numbers that would be over the cap: the DRAFT is not re-checked.
    const s = setup({ subtotal: '9999', invoiced: '9999' });
    await s.service.submit(user, INVOICE_ID, NOW);
    expect(s.tx.$queryRaw).not.toHaveBeenCalled();
    expect(s.tx.invoice.aggregate).not.toHaveBeenCalled();
    expect(s.tx.invoice.updateMany).toHaveBeenCalledTimes(1);
  });

  it('skips the lock and the sum on approve and reject', async () => {
    for (const action of ['approve', 'reject'] as const) {
      const s = setup({ subtotal: '9999', invoiced: '9999' });
      s.tx.invoice.findUnique.mockResolvedValueOnce(
        stored({ status: 'SUBMITTED' }),
      );
      await call(s.service, action, admin);
      expect(s.tx.$queryRaw).not.toHaveBeenCalled();
      expect(s.tx.invoice.aggregate).not.toHaveBeenCalled();
      expect(s.tx.invoice.updateMany).toHaveBeenCalledTimes(1);
    }
  });
});

describe('InvoiceService.submit / approve / reject, who and which status', () => {
  beforeEach(() => waitUntil.mockClear());

  it.each(['submit', 'approve', 'reject'] as const)(
    '%s: 404 when it does not exist, and nothing is written',
    async (action) => {
      const s = setup();
      s.tx.invoice.findUnique.mockResolvedValueOnce(null);
      await expect(call(s.service, action, admin)).rejects.toThrow(
        NotFoundException,
      );
      nothingWritten(s);
    },
  );

  it.each([
    ['another user', { id: OTHER_USER_ID, role: 'USER' } as AuthUser],
    ['an admin who is not the owner', admin],
  ])('submit: 403 for %s', async (_label, who) => {
    const s = setup();
    await expect(s.service.submit(who, INVOICE_ID, NOW)).rejects.toThrow(
      ForbiddenException,
    );
    nothingWritten(s);
    expect(s.tx.$queryRaw).not.toHaveBeenCalled();
  });

  it('submit: 403 comes before 409 (a non-owner never learns the status)', async () => {
    const s = setup();
    s.tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'APPROVED' }),
    );
    await expect(
      s.service.submit({ id: OTHER_USER_ID, role: 'USER' }, INVOICE_ID, NOW),
    ).rejects.toThrow(ForbiddenException);
  });

  it.each([
    ['submit', 'SUBMITTED'],
    ['submit', 'APPROVED'],
    ['approve', 'DRAFT'],
    ['approve', 'REJECTED'],
    ['approve', 'APPROVED'],
    ['reject', 'DRAFT'],
    ['reject', 'REJECTED'],
    ['reject', 'APPROVED'],
  ] as const)(
    '%s from %s: 409 and nothing is written',
    async (action, status) => {
      const s = setup();
      s.tx.invoice.findUnique.mockResolvedValueOnce(stored({ status }));
      await expect(
        call(s.service, action, action === 'submit' ? user : admin),
      ).rejects.toThrow(ConflictException);
      nothingWritten(s);
      expect(s.tx.$queryRaw).not.toHaveBeenCalled();
    },
  );

  it.each(['submit', 'approve', 'reject'] as const)(
    '%s: 409 when the status changed between the read and the write (two clicks at once)',
    async (action) => {
      const s = setup();
      s.tx.invoice.findUnique.mockResolvedValueOnce(
        stored({ status: action === 'submit' ? 'DRAFT' : 'SUBMITTED' }),
      );
      s.tx.invoice.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        call(s.service, action, action === 'submit' ? user : admin),
      ).rejects.toThrow(ConflictException);
      expect(s.tx.activityLog.create).not.toHaveBeenCalled();
      expect(s.notifications.notify).not.toHaveBeenCalled();
      expect(waitUntil).not.toHaveBeenCalled();
    },
  );
});

describe('InvoiceService template snapshot (D29)', () => {
  it('approve saves the current company template, read inside the transaction', async () => {
    const { service, tx } = setup();
    tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    await service.approve(admin, INVOICE_ID, NOW);
    expect(tx.companySettings.findUnique).toHaveBeenCalledWith({
      where: { id: 1 },
      select: { templateConfig: true },
    });
    const data = dataOf(tx.invoice.updateMany);
    expect(data.templateSnapshot).toEqual(
      resolveTemplateConfig(STORED_TEMPLATE),
    );
    expect(data.templateSnapshot).toMatchObject({
      accentColor: '#1A237E',
      terms: 'Pay in 15 days',
      titles: { invoice: 'TAX INVOICE', quotation: 'QUOTATION' },
    });
  });

  it('submit and reject do not read or save a template', async () => {
    const { service, tx } = setup();
    tx.invoice.findUnique.mockResolvedValueOnce(stored({ status: 'DRAFT' }));
    await service.submit(user, INVOICE_ID, NOW);
    const s2 = setup();
    s2.tx.invoice.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    await s2.service.reject(admin, INVOICE_ID, 'Wrong', NOW);
    expect(tx.companySettings.findUnique).not.toHaveBeenCalled();
    expect(s2.tx.companySettings.findUnique).not.toHaveBeenCalled();
    expect(dataOf(tx.invoice.updateMany)).not.toHaveProperty(
      'templateSnapshot',
    );
    expect(dataOf(s2.tx.invoice.updateMany)).not.toHaveProperty(
      'templateSnapshot',
    );
  });
});
