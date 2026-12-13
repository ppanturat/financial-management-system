import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ADMIN_ID,
  INVOICE_ID,
  OTHER_USER_ID,
  USER_ID,
} from '../../test/invoice-fixtures.js';
import { fakeReceiptRow, RECEIPT_ID } from '../../test/receipt-fixtures.js';
import type { AuthUser } from '../auth/index.js';
import { Prisma, type DocStatus } from '../generated/prisma/client.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { resolveTemplateConfig } from '../settings/template-config.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import type { CreateReceiptDto } from './dto/create-receipt.dto.js';
import { buildReceiptListWhere, ReceiptService } from './receipt.service.js';

const waitUntil = vi.hoisted(() => vi.fn());
vi.mock('@vercel/functions', () => ({ waitUntil }));

const user: AuthUser = { id: USER_ID, role: 'USER' };
const admin: AuthUser = { id: ADMIN_ID, role: 'ADMIN' };
// 20:00 UTC on 11 Dec is already 12 Dec in Bangkok.
const NOW = new Date('2026-12-11T20:00:00.000Z');
const dec = (value: string) => new Prisma.Decimal(value);

/** What create reads first: an APPROVED invoice of 10700.00 owned by USER_ID. */
const invoice = (patch: Record<string, unknown> = {}) => ({
  id: INVOICE_ID,
  number: 'INV-20261211-0001',
  status: 'APPROVED' as DocStatus,
  total: dec('10700'),
  createdById: USER_ID,
  customerName: 'ABC Co., Ltd.',
  customerAddress: '123 Road, Bangkok',
  customerContact: null,
  customerTaxId: null,
  ...patch,
});

/** What update, delete and the status moves read first. */
type Current = {
  number: string;
  status: DocStatus;
  createdById: string;
  invoice: { id: string; total: Prisma.Decimal };
};
const stored = (patch: Partial<Current> = {}): Current => ({
  number: 'RC-20261212-0001',
  status: 'DRAFT',
  createdById: USER_ID,
  invoice: { id: INVOICE_ID, total: dec('10700') },
  ...patch,
});

const body = (patch: Partial<CreateReceiptDto> = {}): CreateReceiptDto => ({
  invoiceId: INVOICE_ID,
  paymentDate: '2026-12-11',
  amount: '1000.00',
  paymentMethod: 'BANK_TRANSFER',
  transactionRef: 'TX123',
  receivedBy: '',
  ...patch,
});

/**
 * Records what the service asks Prisma to do, in order, instead of using a
 * database. `received` is what the cap query finds (the invoice's other
 * receipts that are not REJECTED); `amountAfterLock` is what a re-read of the
 * receipt returns after the lock.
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
    invoice?: ReturnType<typeof invoice> | null;
    current?: Current | null;
    received?: string | null;
    amountAfterLock?: string;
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
    $queryRaw: vi.fn(
      async (strings: TemplateStringsArray, ..._v: unknown[]) => {
        if (strings.join('?').includes('document_counters')) {
          order.push('number');
          return [{ last_number: 1 }];
        }
        order.push('lock invoice');
        return [{ id: INVOICE_ID }];
      },
    ),
    receipt: {
      aggregate: vi.fn(async (_args?: unknown) => {
        order.push('sum');
        const received = options.received ?? null;
        return { _sum: { amount: received === null ? null : dec(received) } };
      }),
      create: vi.fn(
        async (args: { data: { number: string; createdById: string } }) => {
          order.push('create');
          return fakeReceiptRow({
            number: args.data.number,
            createdById: args.data.createdById,
          });
        },
      ),
      findUnique: vi.fn(async (_args?: unknown) => {
        order.push('read');
        return options.current === undefined ? stored() : options.current;
      }),
      findUniqueOrThrow: vi.fn(async (args: { select?: unknown }) => {
        if (args.select) {
          order.push('re-read amount');
          return { amount: dec(options.amountAfterLock ?? '1000') };
        }
        return fakeReceiptRow({ status: 'SUBMITTED' });
      }),
      update: vi.fn(async (_args?: unknown) => {
        order.push('update');
        return fakeReceiptRow();
      }),
      delete: vi.fn(async (_args?: unknown) => {
        order.push('delete');
      }),
      updateMany: vi.fn(async (_args?: unknown) => {
        order.push('status');
        return { count: 1 };
      }),
    },
    activityLog: {
      create: vi.fn(async (_args?: unknown) => {
        order.push('log');
      }),
    },
  };
  const prisma = {
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
    invoice: {
      findUnique: vi.fn(async (_args?: unknown) =>
        options.invoice === undefined ? invoice() : options.invoice,
      ),
    },
    receipt: {
      findUnique: vi.fn(async (_args?: unknown) => null as unknown),
    },
  };
  const notify = vi.fn(async (_tx: unknown, _event: unknown) => async () => {});
  const realtime = {
    broadcast: vi.fn(async (_ownerId: string, _change: unknown) => {}),
  };
  const service = new ReceiptService(
    prisma as unknown as PrismaService,
    { notify } as unknown as NotificationsService,
    realtime as unknown as RealtimeService,
  );
  const arg = (mock: { mock: { calls: unknown[][] } }, i = 0) =>
    mock.mock.calls[i][0] as Record<string, any>;
  return { service, realtime, tx, prisma, order, notify, arg };
}

describe('ReceiptService.create', () => {
  it('locks the invoice, sums, then numbers, inserts and logs (D15)', async () => {
    const { service, order, tx, arg } = setup();
    await service.create(user, body(), NOW);
    expect(order).toEqual(['lock invoice', 'sum', 'number', 'create', 'log']);
    expect(arg(tx.receipt.aggregate).where).toEqual({
      invoiceId: INVOICE_ID,
      status: { not: 'REJECTED' },
    });
  });

  it('belongs to the invoice owner even when an admin records it; the log names the admin', async () => {
    const { service, tx, arg } = setup({
      invoice: invoice({ createdById: OTHER_USER_ID }),
    });
    await service.create(admin, body(), NOW);
    expect(arg(tx.receipt.create).data.createdById).toBe(OTHER_USER_ID);
    expect(arg(tx.activityLog.create).data).toMatchObject({
      actorId: ADMIN_ID,
      action: 'CREATE',
      docType: 'RECEIPT',
      details: { invoiceNumber: 'INV-20261211-0001', amount: '1000.00' },
    });
  });

  it('copies the customer from the invoice and stores blank text as null', async () => {
    const { service, tx, arg } = setup();
    await service.create(user, body(), NOW);
    expect(arg(tx.receipt.create).data).toMatchObject({
      invoiceId: INVOICE_ID,
      customerName: 'ABC Co., Ltd.',
      customerAddress: '123 Road, Bangkok',
      customerContact: null,
      transactionRef: 'TX123',
      receivedBy: null,
      paymentMethod: 'BANK_TRANSFER',
    });
    expect(arg(tx.receipt.create).data.amount.toFixed(2)).toBe('1000.00');
  });

  it('dates the receipt Bangkok today when receiptDate is left out', async () => {
    const { service, tx, arg } = setup();
    await service.create(user, body(), NOW);
    expect(arg(tx.receipt.create).data.receiptDate.toISOString()).toBe(
      '2026-12-12T00:00:00.000Z',
    );
  });

  it('accepts a receipt that exactly fills the invoice total', async () => {
    const { service, tx } = setup({ received: '9700.00' });
    await service.create(user, body({ amount: '1000.00' }), NOW);
    expect(tx.receipt.create).toHaveBeenCalled();
  });

  it('answers 409 with the amount left when one cent over, and inserts nothing', async () => {
    const { service, tx } = setup({ received: '9700.01' });
    const call = service.create(user, body({ amount: '1000.00' }), NOW);
    await expect(call).rejects.toThrow(ConflictException);
    await expect(call).rejects.toThrow(/Only 999\.99 .* left/);
    expect(tx.receipt.create).not.toHaveBeenCalled();
  });

  it('404 when the invoice does not exist', async () => {
    const { service, prisma } = setup({ invoice: null });
    await expect(service.create(user, body(), NOW)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("403 when a User records a payment on someone else's invoice", async () => {
    const { service, prisma } = setup({
      invoice: invoice({ createdById: OTHER_USER_ID }),
    });
    await expect(service.create(user, body(), NOW)).rejects.toThrow(
      ForbiddenException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(['DRAFT', 'SUBMITTED', 'REJECTED'] as const)(
    '409 when the invoice is %s',
    async (status) => {
      const { service, prisma } = setup({ invoice: invoice({ status }) });
      await expect(service.create(user, body(), NOW)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );
});

describe('ReceiptService.update', () => {
  it('reads, locks, sums without itself, then updates and logs', async () => {
    const { service, order, tx, arg } = setup();
    await service.update(user, RECEIPT_ID, body());
    expect(order).toEqual(['read', 'lock invoice', 'sum', 'update', 'log']);
    expect(arg(tx.receipt.aggregate).where).toEqual({
      invoiceId: INVOICE_ID,
      status: { not: 'REJECTED' },
      id: { not: RECEIPT_ID },
    });
    expect(arg(tx.receipt.update).where).toEqual({
      id: RECEIPT_ID,
      status: { in: ['DRAFT', 'REJECTED'] },
    });
  });

  it('409 when the new amount does not fit, and writes nothing', async () => {
    const { service, tx } = setup({ received: '10000' });
    await expect(
      service.update(user, RECEIPT_ID, body({ amount: '700.01' })),
    ).rejects.toThrow(ConflictException);
    expect(tx.receipt.update).not.toHaveBeenCalled();
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it('keeps the stored receiptDate when left out and sets it when given', async () => {
    const first = setup();
    await first.service.update(user, RECEIPT_ID, body());
    expect(first.arg(first.tx.receipt.update).data).not.toHaveProperty(
      'receiptDate',
    );

    const second = setup();
    await second.service.update(
      user,
      RECEIPT_ID,
      body({ receiptDate: '2026-12-20' }),
    );
    expect(
      second.arg(second.tx.receipt.update).data.receiptDate.toISOString(),
    ).toBe('2026-12-20T00:00:00.000Z');
  });

  it('never changes the invoice or the customer', async () => {
    const { service, tx, arg } = setup();
    await service.update(user, RECEIPT_ID, body());
    const data = arg(tx.receipt.update).data;
    for (const key of ['invoiceId', 'customerName', 'createdById', 'status']) {
      expect(data).not.toHaveProperty(key);
    }
  });

  it('404, 403 for an admin who is not the owner, 409 when SUBMITTED', async () => {
    await expect(
      setup({ current: null }).service.update(user, RECEIPT_ID, body()),
    ).rejects.toThrow(NotFoundException);
    await expect(
      setup().service.update(admin, RECEIPT_ID, body()),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      setup({ current: stored({ status: 'SUBMITTED' }) }).service.update(
        user,
        RECEIPT_ID,
        body(),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('409 when the status changed between the read and the write (P2025)', async () => {
    const { service, tx } = setup();
    tx.receipt.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('No record', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );
    await expect(service.update(user, RECEIPT_ID, body())).rejects.toThrow(
      ConflictException,
    );
  });
});

describe('ReceiptService.remove', () => {
  it('deletes a DRAFT of the owner and logs it', async () => {
    const { service, order, tx, arg } = setup();
    await service.remove(user, RECEIPT_ID);
    expect(order).toEqual(['read', 'delete', 'log']);
    expect(arg(tx.receipt.delete).where).toEqual({
      id: RECEIPT_ID,
      status: { in: ['DRAFT', 'REJECTED'] },
    });
  });

  it('409 for an APPROVED receipt', async () => {
    const { service, tx } = setup({ current: stored({ status: 'APPROVED' }) });
    await expect(service.remove(user, RECEIPT_ID)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.receipt.delete).not.toHaveBeenCalled();
  });
});

describe('ReceiptService status moves', () => {
  it('submit from DRAFT takes no lock and no sum, and notifies as a RECEIPT', async () => {
    const { service, order, notify } = setup();
    await service.submit(user, RECEIPT_ID, NOW);
    expect(order).toEqual(['read', 'status', 'log']);
    expect(notify.mock.calls[0][1]).toEqual({
      action: 'SUBMITTED',
      docType: 'RECEIPT',
      docId: RECEIPT_ID,
      docNumber: 'RC-20261212-0001',
      actorId: USER_ID,
      ownerId: USER_ID,
    });
  });

  it('resubmit from REJECTED locks, re-reads the amount, then checks the cap without itself', async () => {
    const { service, order, tx, arg } = setup({
      current: stored({ status: 'REJECTED' }),
    });
    await service.submit(user, RECEIPT_ID, NOW);
    expect(order.slice(0, 4)).toEqual([
      'read',
      'lock invoice',
      're-read amount',
      'lock invoice',
    ]);
    expect(order.slice(4)).toEqual(['sum', 'status', 'log']);
    expect(arg(tx.receipt.aggregate).where.id).toEqual({ not: RECEIPT_ID });
  });

  it('resubmit uses the amount read after the lock: 409 if it no longer fits', async () => {
    const { service, tx } = setup({
      current: stored({ status: 'REJECTED' }),
      received: '10000',
      amountAfterLock: '700.01',
    });
    await expect(service.submit(user, RECEIPT_ID, NOW)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.receipt.updateMany).not.toHaveBeenCalled();
  });

  it('resubmit that exactly fits goes through', async () => {
    const { service, tx } = setup({
      current: stored({ status: 'REJECTED' }),
      received: '10000',
      amountAfterLock: '700.00',
    });
    await service.submit(user, RECEIPT_ID, NOW);
    expect(tx.receipt.updateMany).toHaveBeenCalled();
  });

  it('approve takes no lock and no sum, and notifies the owner', async () => {
    const { service, order, notify } = setup({
      current: stored({ status: 'SUBMITTED' }),
    });
    await service.approve(admin, RECEIPT_ID, NOW);
    expect(order).toEqual([
      'read',
      'companySettings.findUnique',
      'status',
      'log',
    ]);
    expect(notify.mock.calls[0][1]).toMatchObject({
      action: 'APPROVED',
      actorId: ADMIN_ID,
      ownerId: USER_ID,
    });
  });

  it('reject passes the reason to the log and the notification', async () => {
    const { service, tx, notify, arg } = setup({
      current: stored({ status: 'SUBMITTED' }),
    });
    await service.reject(admin, RECEIPT_ID, 'Wrong amount', NOW);
    expect(arg(tx.activityLog.create).data.details).toMatchObject({
      from: 'SUBMITTED',
      to: 'REJECTED',
      reason: 'Wrong amount',
    });
    expect(notify.mock.calls[0][1]).toMatchObject({ reason: 'Wrong amount' });
  });

  it('403 when someone other than the owner submits, admins included', async () => {
    await expect(
      setup().service.submit(admin, RECEIPT_ID, NOW),
    ).rejects.toThrow(ForbiddenException);
  });

  it('404 for a missing receipt, 409 for a wrong status', async () => {
    await expect(
      setup({ current: null }).service.approve(admin, RECEIPT_ID, NOW),
    ).rejects.toThrow(NotFoundException);
    await expect(
      setup().service.approve(admin, RECEIPT_ID, NOW),
    ).rejects.toThrow(ConflictException);
  });
});

describe('ReceiptService.get', () => {
  it('404 when missing, 403 for a User who is not the owner, fine for an admin', async () => {
    const { service, prisma } = setup();
    await expect(service.get(user, RECEIPT_ID)).rejects.toThrow(
      NotFoundException,
    );
    prisma.receipt.findUnique.mockResolvedValue(
      fakeReceiptRow({ createdById: OTHER_USER_ID }),
    );
    await expect(service.get(user, RECEIPT_ID)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.get(admin, RECEIPT_ID)).resolves.toMatchObject({
      id: RECEIPT_ID,
      invoiceNumber: 'INV-20261211-0001',
    });
  });
});

describe('buildReceiptListWhere', () => {
  it("scopes a User to their own receipts, even with another user's invoiceId", () => {
    expect(buildReceiptListWhere(user, { invoiceId: INVOICE_ID })).toEqual({
      createdById: USER_ID,
      invoiceId: INVOICE_ID,
    });
  });

  it('gives an admin every receipt, filtered only by what was asked', () => {
    expect(buildReceiptListWhere(admin, { status: 'SUBMITTED' })).toEqual({
      status: 'SUBMITTED',
    });
  });
});

describe('ReceiptService realtime (D18)', () => {
  beforeEach(() => waitUntil.mockClear());
  const flush = () =>
    Promise.all(waitUntil.mock.calls.map((call) => call[0] as Promise<void>));

  it('create: broadcasts to the invoice owner, not to the admin who recorded it', async () => {
    const { service, realtime } = setup({
      invoice: invoice({ createdById: OTHER_USER_ID }),
    });
    const json = await service.create(admin, body(), NOW);
    await flush();
    expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(OTHER_USER_ID, {
      docType: 'RECEIPT',
      id: json.id,
      status: 'DRAFT',
    });
  });

  it('delete: broadcasts DELETED to the owner', async () => {
    const { service, realtime } = setup();
    await service.remove(user, RECEIPT_ID);
    await flush();
    expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(USER_ID, {
      docType: 'RECEIPT',
      id: RECEIPT_ID,
      status: 'DELETED',
    });
  });

  it('submit: broadcasts after the notification job', async () => {
    const { service, realtime } = setup();
    await service.submit(user, RECEIPT_ID, NOW);
    expect(waitUntil).toHaveBeenCalledTimes(2);
    await flush();
    expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(
      USER_ID,
      expect.objectContaining({ docType: 'RECEIPT', id: RECEIPT_ID }),
    );
  });
});

describe('ReceiptService template snapshot (D29)', () => {
  it('approve saves the current company template, read inside the transaction', async () => {
    const { service, tx } = setup({ current: stored({ status: 'SUBMITTED' }) });
    await service.approve(admin, RECEIPT_ID, NOW);
    expect(tx.companySettings.findUnique).toHaveBeenCalledWith({
      where: { id: 1 },
      select: { templateConfig: true },
    });
    const data = dataOf(tx.receipt.updateMany);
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
    const { service, tx } = setup({ current: stored({ status: 'DRAFT' }) });
    await service.submit(user, RECEIPT_ID, NOW);
    const s2 = setup({ current: stored({ status: 'SUBMITTED' }) });
    await s2.service.reject(admin, RECEIPT_ID, 'Wrong', NOW);
    expect(tx.companySettings.findUnique).not.toHaveBeenCalled();
    expect(s2.tx.companySettings.findUnique).not.toHaveBeenCalled();
    expect(dataOf(tx.receipt.updateMany)).not.toHaveProperty(
      'templateSnapshot',
    );
    expect(dataOf(s2.tx.receipt.updateMany)).not.toHaveProperty(
      'templateSnapshot',
    );
  });
});
