import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ADMIN_ID,
  fakeQuotationRow,
  OTHER_USER_ID,
  QUOTATION_ID,
  USER_ID,
} from '../../test/quotation-fixtures.js';
import type { AuthUser } from '../auth/index.js';
import { Prisma, type DocStatus } from '../generated/prisma/client.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { resolveTemplateConfig } from '../settings/template-config.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import type { CreateQuotationDto } from './dto/create-quotation.dto.js';
import { buildListWhere, QuotationService } from './quotation.service.js';

const waitUntil = vi.hoisted(() => vi.fn());
vi.mock('@vercel/functions', () => ({ waitUntil }));

const user: AuthUser = { id: USER_ID, role: 'USER' };
const admin: AuthUser = { id: ADMIN_ID, role: 'ADMIN' };

const body = (patch: Partial<CreateQuotationDto> = {}): CreateQuotationDto => ({
  customerName: 'ABC Co., Ltd.',
  customerAddress: '123 Road, Bangkok',
  customerContact: '',
  customerTaxId: null,
  issueDate: '2026-12-11',
  validUntil: '2027-01-10',
  vatRate: '7.00',
  notes: undefined,
  items: [
    { description: 'Website design', quantity: '1', unitPrice: '10000.00' },
  ],
  ...patch,
});

/** What findForChange reads: the stored row's key fields. */
const stored = (
  patch: Partial<{
    status: DocStatus;
    createdById: string;
    issueDate: Date;
  }> = {},
) => ({
  number: 'Q-20261211-0001',
  status: 'DRAFT' as DocStatus,
  createdById: USER_ID,
  issueDate: new Date('2026-12-11T00:00:00.000Z'),
  ...patch,
});

const p2025 = () =>
  new Prisma.PrismaClientKnownRequestError('No record found', {
    code: 'P2025',
    clientVersion: 'test',
  });

/** Records what the service asks Prisma to do, in order, instead of using a database. */
/** The company template stored when the document is approved (D29). */
const STORED_TEMPLATE = {
  accentColor: '#1A237E',
  titles: { invoice: 'TAX INVOICE' },
  terms: 'Pay in 15 days',
};

/** The `data` of the first updateMany call (the status move). */
const dataOf = (fn: { mock: { calls: unknown[][] } }) =>
  (fn.mock.calls[0][0] as { data: Record<string, unknown> }).data;

function setup() {
  const order: string[] = [];
  const counterArgs: unknown[][] = [];
  const tx = {
    companySettings: {
      findUnique: vi.fn(async (_args: unknown) => {
        order.push('companySettings.findUnique');
        return { templateConfig: STORED_TEMPLATE };
      }),
    },
    $queryRaw: vi.fn(async (...args: unknown[]) => {
      order.push('nextNumber');
      counterArgs.push(args);
      return [{ last_number: 1 }];
    }),
    quotation: {
      create: vi.fn(
        async (args: { data: { number: string; createdById: string } }) => {
          order.push('quotation.create');
          return fakeQuotationRow({
            number: args.data.number,
            createdById: args.data.createdById,
          });
        },
      ),
      findUnique: vi.fn(async (_args: unknown): Promise<unknown> => {
        order.push('quotation.findUnique');
        return stored();
      }),
      update: vi.fn(async (_args: unknown): Promise<unknown> => {
        order.push('quotation.update');
        return fakeQuotationRow();
      }),
      delete: vi.fn(async (_args: unknown): Promise<unknown> => {
        order.push('quotation.delete');
        return {};
      }),
      updateMany: vi.fn(async (_args: unknown): Promise<{ count: number }> => {
        order.push('quotation.updateMany');
        return { count: 1 };
      }),
      findUniqueOrThrow: vi.fn(async (_args: unknown): Promise<unknown> => {
        order.push('quotation.findUniqueOrThrow');
        return fakeQuotationRow({ status: 'SUBMITTED' });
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
    quotation: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn() },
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
  const service = new QuotationService(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    realtime as unknown as RealtimeService,
  );
  return {
    service,
    realtime,
    prisma,
    tx,
    order,
    counterArgs,
    notifications,
    after,
  };
}

const createdData = (tx: ReturnType<typeof setup>['tx']) =>
  tx.quotation.create.mock.calls[0][0].data as Record<string, any>;
const updateArgs = (tx: ReturnType<typeof setup>['tx']) =>
  tx.quotation.update.mock.calls[0][0] as Record<string, any>;

describe('QuotationService.create', () => {
  it('does number, insert and log in one transaction, in that order', async () => {
    const { service, prisma, order } = setup();
    await service.create(user, body());
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'nextNumber',
      'quotation.create',
      'activityLog.create',
    ]);
  });

  it('asks the counter for a QUOTATION number (Q- prefix)', async () => {
    const { service, counterArgs } = setup();
    const json = await service.create(user, body());
    expect(counterArgs[0]).toContain('QUOTATION');
    expect(json.number).toMatch(/^Q-\d{8}-\d{4}$/);
  });

  it('stores server-calculated totals and the caller as owner, never client values', async () => {
    const { service, tx } = setup();
    await service.create(user, body());
    const data = createdData(tx);
    expect(data.number).toMatch(/^Q-\d{8}-0001$/);
    expect(data.subtotal.toFixed(2)).toBe('10000.00');
    expect(data.vatRate.toFixed(2)).toBe('7.00');
    expect(data.vatAmount.toFixed(2)).toBe('700.00');
    expect(data.total.toFixed(2)).toBe('10700.00');
    expect(data.createdById).toBe(USER_ID);
    expect(data).not.toHaveProperty('status');
  });

  it('writes the lines numbered from 1 with rounded amounts', async () => {
    const { service, tx } = setup();
    await service.create(
      user,
      body({
        items: [
          { description: 'A', quantity: '2.5', unitPrice: '0.10' },
          { description: 'B', quantity: '3', unitPrice: '19.99' },
        ],
      }),
    );
    const lines = createdData(tx).items.create;
    expect(
      lines.map((l: any) => [l.lineNo, l.description, l.lineTotal.toFixed(2)]),
    ).toEqual([
      [1, 'A', '0.25'],
      [2, 'B', '59.97'],
    ]);
  });

  it('turns empty or missing optional text into null and dates into midnight UTC', async () => {
    const { service, tx } = setup();
    await service.create(user, body());
    const data = createdData(tx);
    expect(data.customerAddress).toBe('123 Road, Bangkok');
    expect(data.customerContact).toBeNull();
    expect(data.customerTaxId).toBeNull();
    expect(data.notes).toBeNull();
    expect(data.issueDate.toISOString()).toBe('2026-12-11T00:00:00.000Z');
    expect(data.validUntil.toISOString()).toBe('2027-01-10T00:00:00.000Z');
  });

  it('defaults issueDate to today in Bangkok, and the number uses the same day', async () => {
    const { service, tx, counterArgs } = setup();
    // 17:30 UTC on 10 Dec is 00:30 on 11 Dec in Bangkok.
    const now = new Date('2026-12-10T17:30:00Z');
    await service.create(user, body({ issueDate: undefined }), now);
    expect(createdData(tx).issueDate.toISOString()).toBe(
      '2026-12-11T00:00:00.000Z',
    );
    expect(counterArgs[0]).toContain('2026-12-11');
  });

  it('writes a CREATE activity log naming the actor, the quotation and its number', async () => {
    const { service, tx } = setup();
    await service.create(admin, body());
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: ADMIN_ID,
        action: 'CREATE',
        docType: 'QUOTATION',
        docId: QUOTATION_ID,
        details: { number: expect.stringMatching(/^Q-\d{8}-\d{4}$/) },
      },
    });
    expect(createdData(tx).createdById).toBe(ADMIN_ID);
  });

  it('returns the detail JSON of the saved quotation', async () => {
    const { service } = setup();
    const json = await service.create(user, body());
    expect(json).toMatchObject({
      status: 'DRAFT',
      total: '10700.00',
      validUntil: '2027-01-10',
      createdBy: { id: USER_ID },
    });
    expect(json.items).toHaveLength(1);
  });

  it('rejects validUntil before issueDate with 400 and starts no transaction', async () => {
    const { service, prisma } = setup();
    await expect(
      service.create(
        user,
        body({ issueDate: '2026-12-11', validUntil: '2026-12-10' }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows validUntil on the issue day', async () => {
    const { service } = setup();
    await expect(
      service.create(
        user,
        body({ issueDate: '2026-12-11', validUntil: '2026-12-11' }),
      ),
    ).resolves.toBeDefined();
  });

  it('rejects amounts that would overflow numeric(12,2) with 400 and starts no transaction', async () => {
    const { service, prisma } = setup();
    await expect(
      service.create(
        user,
        body({
          items: [
            { description: 'x', quantity: '9999999999.99', unitPrice: '2' },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('answers 400 when every line totals 0 (D27), without a transaction', async () => {
    const { service, prisma } = setup();
    await expect(
      service.create(
        user,
        body({
          items: [
            { description: 'Free setup', quantity: '1', unitPrice: '0' },
            { description: 'Free support', quantity: '2', unitPrice: '0.00' },
          ],
        }),
      ),
    ).rejects.toThrow('The subtotal must be above 0.00');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows one free line (unit price 0) next to a paid line (D27)', async () => {
    const { service } = setup();
    await expect(
      service.create(
        user,
        body({
          items: [
            { description: 'Website', quantity: '1', unitPrice: '1000.00' },
            { description: 'Free setup', quantity: '1', unitPrice: '0' },
          ],
        }),
      ),
    ).resolves.toBeDefined();
  });
});

describe('buildListWhere', () => {
  it('limits a User to their own quotations and lets an Admin see all', () => {
    expect(buildListWhere(user, {})).toEqual({ createdById: USER_ID });
    expect(buildListWhere(admin, {})).toEqual({});
  });

  it('adds the status filter', () => {
    expect(buildListWhere(user, { status: 'SUBMITTED' })).toEqual({
      createdById: USER_ID,
      status: 'SUBMITTED',
    });
  });

  it('searches number and customer name, case-insensitively', () => {
    expect(buildListWhere(admin, { search: 'abc' })).toEqual({
      OR: [
        { number: { contains: 'abc', mode: 'insensitive' } },
        { customerName: { contains: 'abc', mode: 'insensitive' } },
      ],
    });
  });

  it('never lets status or search widen a User past their own quotations', () => {
    const where = buildListWhere(user, { status: 'APPROVED', search: 'x' });
    expect(where.createdById).toBe(USER_ID);
    expect(where.OR).toHaveLength(2);
  });

  it('ignores a blank search', () => {
    expect(buildListWhere(user, { search: '   ' })).toEqual({
      createdById: USER_ID,
    });
  });
});

describe('QuotationService.list', () => {
  it('queries the right page, newest first with a stable tie-break, and returns the envelope', async () => {
    const { service, prisma } = setup();
    prisma.quotation.findMany.mockResolvedValue([fakeQuotationRow()]);
    prisma.quotation.count.mockResolvedValue(41);

    const result = await service.list(user, {
      page: 3,
      pageSize: 10,
      status: 'DRAFT',
    });

    const args = prisma.quotation.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ createdById: USER_ID, status: 'DRAFT' });
    expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(args.skip).toBe(20);
    expect(args.take).toBe(10);
    expect(prisma.quotation.count).toHaveBeenCalledWith({ where: args.where });
    expect(result).toMatchObject({ total: 41, page: 3, pageSize: 10 });
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).not.toHaveProperty('items');
  });

  it('uses the defaults and no owner filter for an Admin', async () => {
    const { service, prisma } = setup();
    prisma.quotation.findMany.mockResolvedValue([]);
    prisma.quotation.count.mockResolvedValue(0);
    const result = await service.list(admin, {});
    expect(prisma.quotation.findMany.mock.calls[0][0].where).toEqual({});
    expect(result).toEqual({ data: [], total: 0, page: 1, pageSize: 20 });
  });
});

describe('QuotationService.get', () => {
  it('returns your own quotation', async () => {
    const { service, prisma } = setup();
    prisma.quotation.findUnique.mockResolvedValue(fakeQuotationRow());
    const json = await service.get(user, QUOTATION_ID);
    expect(json.id).toBe(QUOTATION_ID);
    expect(json.items).toHaveLength(1);
  });

  it('loads only the subtotals of non-REJECTED invoices and returns what is left (D22)', async () => {
    const { service, prisma } = setup();
    prisma.quotation.findUnique.mockResolvedValue(
      fakeQuotationRow({
        invoices: [{ subtotal: new Prisma.Decimal('4000') }],
      }),
    );
    const json = await service.get(user, QUOTATION_ID);
    expect(prisma.quotation.findUnique).toHaveBeenCalledWith({
      where: { id: QUOTATION_ID },
      include: expect.objectContaining({
        invoices: {
          where: { status: { not: 'REJECTED' } },
          select: { subtotal: true },
        },
      }),
    });
    expect(json.invoicedSubtotal).toBe('4000.00');
    expect(json.remainingSubtotal).toBe('6000.00');
  });

  it('lets an Admin read anyone’s quotation', async () => {
    const { service, prisma } = setup();
    prisma.quotation.findUnique.mockResolvedValue(
      fakeQuotationRow({ createdById: OTHER_USER_ID }),
    );
    await expect(service.get(admin, QUOTATION_ID)).resolves.toBeDefined();
  });

  it('answers 403 for another user’s quotation', async () => {
    const { service, prisma } = setup();
    prisma.quotation.findUnique.mockResolvedValue(
      fakeQuotationRow({ createdById: OTHER_USER_ID }),
    );
    await expect(service.get(user, QUOTATION_ID)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('answers 404 when it does not exist', async () => {
    const { service, prisma } = setup();
    prisma.quotation.findUnique.mockResolvedValue(null);
    await expect(service.get(user, QUOTATION_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('QuotationService.update', () => {
  it('reads, updates and logs in one transaction, in that order', async () => {
    const { service, prisma, order } = setup();
    await service.update(user, QUOTATION_ID, body());
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'quotation.findUnique',
      'quotation.update',
      'activityLog.create',
    ]);
  });

  it('replaces every line and stores recalculated totals', async () => {
    const { service, tx } = setup();
    await service.update(
      user,
      QUOTATION_ID,
      body({
        vatRate: '10',
        items: [
          { description: 'A', quantity: '2', unitPrice: '100' },
          { description: 'B', quantity: '1', unitPrice: '50.50' },
        ],
      }),
    );
    const { data } = updateArgs(tx);
    expect(data.items.deleteMany).toEqual({});
    expect(
      data.items.create.map((l: any) => [l.lineNo, l.lineTotal.toFixed(2)]),
    ).toEqual([
      [1, '200.00'],
      [2, '50.50'],
    ]);
    expect(data.subtotal.toFixed(2)).toBe('250.50');
    expect(data.vatAmount.toFixed(2)).toBe('25.05');
    expect(data.total.toFixed(2)).toBe('275.55');
  });

  it('only updates a row that is still DRAFT or REJECTED', async () => {
    const { service, tx } = setup();
    await service.update(user, QUOTATION_ID, body());
    expect(updateArgs(tx).where).toEqual({
      id: QUOTATION_ID,
      status: { in: ['DRAFT', 'REJECTED'] },
    });
  });

  it('keeps status, reject reason, number and owner', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'REJECTED' }),
    );
    await service.update(user, QUOTATION_ID, body());
    const { data } = updateArgs(tx);
    for (const key of [
      'status',
      'rejectReason',
      'rejectedAt',
      'rejectedById',
      'number',
      'createdById',
    ]) {
      expect(data).not.toHaveProperty(key);
    }
  });

  it('keeps the stored issueDate when the body has none', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ issueDate: new Date('2026-11-01T00:00:00.000Z') }),
    );
    await service.update(user, QUOTATION_ID, body({ issueDate: undefined }));
    expect(updateArgs(tx).data.issueDate.toISOString()).toBe(
      '2026-11-01T00:00:00.000Z',
    );
  });

  it('uses the body issueDate when given', async () => {
    const { service, tx } = setup();
    await service.update(user, QUOTATION_ID, body({ issueDate: '2026-12-20' }));
    expect(updateArgs(tx).data.issueDate.toISOString()).toBe(
      '2026-12-20T00:00:00.000Z',
    );
  });

  it('writes an UPDATE activity log with the number', async () => {
    const { service, tx } = setup();
    await service.update(user, QUOTATION_ID, body());
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: USER_ID,
        action: 'UPDATE',
        docType: 'QUOTATION',
        docId: QUOTATION_ID,
        details: { number: 'Q-20261211-0001' },
      },
    });
  });

  it('answers 400 for validUntil before the body issueDate, without a transaction', async () => {
    const { service, prisma } = setup();
    await expect(
      service.update(
        user,
        QUOTATION_ID,
        body({ issueDate: '2026-12-11', validUntil: '2026-12-10' }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('answers 400 for validUntil before the stored issueDate, and writes nothing', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ issueDate: new Date('2026-12-20T00:00:00.000Z') }),
    );
    await expect(
      service.update(
        user,
        QUOTATION_ID,
        body({ issueDate: undefined, validUntil: '2026-12-19' }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.quotation.update).not.toHaveBeenCalled();
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it('answers 400 for amounts that overflow, without a transaction', async () => {
    const { service, prisma } = setup();
    await expect(
      service.update(
        user,
        QUOTATION_ID,
        body({
          items: [
            { description: 'x', quantity: '9999999999.99', unitPrice: '2' },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('answers 400 when every line totals 0 (D27), without a transaction', async () => {
    const { service, prisma } = setup();
    await expect(
      service.update(
        user,
        QUOTATION_ID,
        body({
          items: [
            { description: 'Free setup', quantity: '1', unitPrice: '0' },
            { description: 'Free support', quantity: '2', unitPrice: '0.00' },
          ],
        }),
      ),
    ).rejects.toThrow('The subtotal must be above 0.00');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('answers 404 when it does not exist', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.update(user, QUOTATION_ID, body()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.quotation.update).not.toHaveBeenCalled();
  });

  it('answers 403 to another user and to an admin who is not the owner', async () => {
    for (const caller of [{ id: OTHER_USER_ID, role: 'USER' }, admin]) {
      const { service, tx } = setup();
      await expect(
        service.update(caller as AuthUser, QUOTATION_ID, body()),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(tx.quotation.update).not.toHaveBeenCalled();
    }
  });

  it.each<DocStatus>(['SUBMITTED', 'APPROVED'])(
    'answers 409 for a %s quotation',
    async (status) => {
      const { service, tx } = setup();
      tx.quotation.findUnique.mockResolvedValueOnce(stored({ status }));
      await expect(
        service.update(user, QUOTATION_ID, body()),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.quotation.update).not.toHaveBeenCalled();
    },
  );

  it('answers 409 when the status changed between the read and the write', async () => {
    const { service, tx } = setup();
    tx.quotation.update.mockRejectedValueOnce(p2025());
    await expect(
      service.update(user, QUOTATION_ID, body()),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });

  it('does not hide other database errors', async () => {
    const { service, tx } = setup();
    const boom = new Error('connection lost');
    tx.quotation.update.mockRejectedValueOnce(boom);
    await expect(service.update(user, QUOTATION_ID, body())).rejects.toBe(boom);
  });
});

describe('QuotationService.remove', () => {
  it('reads, deletes and logs in one transaction, in that order', async () => {
    const { service, prisma, order } = setup();
    await expect(service.remove(user, QUOTATION_ID)).resolves.toBeUndefined();
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'quotation.findUnique',
      'quotation.delete',
      'activityLog.create',
    ]);
  });

  it('only deletes a row that is still DRAFT or REJECTED', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'REJECTED' }),
    );
    await service.remove(user, QUOTATION_ID);
    expect(tx.quotation.delete).toHaveBeenCalledWith({
      where: { id: QUOTATION_ID, status: { in: ['DRAFT', 'REJECTED'] } },
    });
  });

  it('writes a DELETE activity log with the number', async () => {
    const { service, tx } = setup();
    await service.remove(user, QUOTATION_ID);
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: USER_ID,
        action: 'DELETE',
        docType: 'QUOTATION',
        docId: QUOTATION_ID,
        details: { number: 'Q-20261211-0001' },
      },
    });
  });

  it('answers 404 when it does not exist', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(null);
    await expect(service.remove(user, QUOTATION_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(tx.quotation.delete).not.toHaveBeenCalled();
  });

  it('answers 403 to an admin who is not the owner', async () => {
    const { service, tx } = setup();
    await expect(service.remove(admin, QUOTATION_ID)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(tx.quotation.delete).not.toHaveBeenCalled();
  });

  it.each<DocStatus>(['SUBMITTED', 'APPROVED'])(
    'answers 409 for a %s quotation',
    async (status) => {
      const { service, tx } = setup();
      tx.quotation.findUnique.mockResolvedValueOnce(stored({ status }));
      await expect(service.remove(user, QUOTATION_ID)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(tx.quotation.delete).not.toHaveBeenCalled();
    },
  );

  it('answers 409 when the status changed between the read and the delete', async () => {
    const { service, tx } = setup();
    tx.quotation.delete.mockRejectedValueOnce(p2025());
    await expect(service.remove(user, QUOTATION_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });
});

const NOW = new Date('2026-12-11T05:00:00.000Z');

describe('QuotationService.submit / approve / reject', () => {
  beforeEach(() => waitUntil.mockClear());

  it('submit: read, conditional update, log, notify, re-read in one transaction', async () => {
    const { service, prisma, order } = setup();
    await service.submit(user, QUOTATION_ID, NOW);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'quotation.findUnique',
      'quotation.updateMany',
      'activityLog.create',
      'notify',
      'quotation.findUniqueOrThrow',
    ]);
  });

  it('submit: moves DRAFT or REJECTED to SUBMITTED and clears the reject fields', async () => {
    for (const status of ['DRAFT', 'REJECTED'] as const) {
      const { service, tx } = setup();
      tx.quotation.findUnique.mockResolvedValueOnce(stored({ status }));
      await service.submit(user, QUOTATION_ID, NOW);
      expect(tx.quotation.updateMany).toHaveBeenCalledWith({
        where: { id: QUOTATION_ID, status: { in: ['DRAFT', 'REJECTED'] } },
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

  it('submit: writes a SUBMIT log and notifies with the SUBMITTED event', async () => {
    const { service, tx, notifications } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'REJECTED' }),
    );
    await service.submit(user, QUOTATION_ID, NOW);
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: USER_ID,
        action: 'SUBMIT',
        docType: 'QUOTATION',
        docId: QUOTATION_ID,
        details: {
          from: 'REJECTED',
          to: 'SUBMITTED',
          number: 'Q-20261211-0001',
        },
      },
    });
    expect(notifications.notify).toHaveBeenCalledWith(tx, {
      action: 'SUBMITTED',
      docType: 'QUOTATION',
      docId: QUOTATION_ID,
      docNumber: 'Q-20261211-0001',
      actorId: USER_ID,
      ownerId: USER_ID,
    });
  });

  it('approve: SUBMITTED -> APPROVED with approver, log and owner notification', async () => {
    const { service, tx, notifications } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    await service.approve(admin, QUOTATION_ID, NOW);
    expect(tx.quotation.updateMany).toHaveBeenCalledWith({
      where: { id: QUOTATION_ID, status: { in: ['SUBMITTED'] } },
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
        docType: 'QUOTATION',
        docId: QUOTATION_ID,
        details: {
          from: 'SUBMITTED',
          to: 'APPROVED',
          number: 'Q-20261211-0001',
        },
      },
    });
    expect(notifications.notify).toHaveBeenCalledWith(tx, {
      action: 'APPROVED',
      docType: 'QUOTATION',
      docId: QUOTATION_ID,
      docNumber: 'Q-20261211-0001',
      actorId: ADMIN_ID,
      ownerId: USER_ID,
    });
  });

  it('approve: an admin may approve their own quotation (D8)', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED', createdById: ADMIN_ID }),
    );
    await expect(
      service.approve(admin, QUOTATION_ID, NOW),
    ).resolves.toBeDefined();
  });

  it('reject: SUBMITTED -> REJECTED with reason in data, log and notification', async () => {
    const { service, tx, notifications } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    await service.reject(admin, QUOTATION_ID, 'Wrong price', NOW);
    expect(tx.quotation.updateMany).toHaveBeenCalledWith({
      where: { id: QUOTATION_ID, status: { in: ['SUBMITTED'] } },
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
        docType: 'QUOTATION',
        docId: QUOTATION_ID,
        details: {
          from: 'SUBMITTED',
          to: 'REJECTED',
          number: 'Q-20261211-0001',
          reason: 'Wrong price',
        },
      },
    });
    expect(notifications.notify).toHaveBeenCalledWith(tx, {
      action: 'REJECTED',
      docType: 'QUOTATION',
      docId: QUOTATION_ID,
      docNumber: 'Q-20261211-0001',
      actorId: ADMIN_ID,
      ownerId: USER_ID,
      reason: 'Wrong price',
    });
  });

  it('returns the full detail read inside the transaction', async () => {
    const { service, tx } = setup();
    const json = await service.submit(user, QUOTATION_ID, NOW);
    expect(tx.quotation.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id: QUOTATION_ID },
      include: expect.objectContaining({ items: expect.anything() }),
    });
    expect(json).toMatchObject({ id: QUOTATION_ID, status: 'SUBMITTED' });
    expect(json.items).toHaveLength(1);
  });

  it('passes the after-commit function to waitUntil after the transaction', async () => {
    const { service, after } = setup();
    await service.submit(user, QUOTATION_ID, NOW);
    expect(waitUntil).toHaveBeenCalledTimes(2);
    await waitUntil.mock.calls[0][0];
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('a failing after-commit send does not fail the request', async () => {
    const { service, after } = setup();
    after.mockRejectedValueOnce(new Error('SMTP down'));
    await expect(
      service.submit(user, QUOTATION_ID, NOW),
    ).resolves.toBeDefined();
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined();
  });

  const call = (
    service: QuotationService,
    action: 'submit' | 'approve' | 'reject',
    who: AuthUser,
  ) =>
    action === 'reject'
      ? service.reject(who, QUOTATION_ID, 'x', NOW)
      : service[action](who, QUOTATION_ID, NOW);

  it.each(['submit', 'approve', 'reject'] as const)(
    '%s: 404 when it does not exist, and nothing is written',
    async (action) => {
      const { service, tx, notifications } = setup();
      tx.quotation.findUnique.mockResolvedValueOnce(null);
      await expect(call(service, action, admin)).rejects.toThrow(
        NotFoundException,
      );
      expect(tx.quotation.updateMany).not.toHaveBeenCalled();
      expect(tx.activityLog.create).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
      expect(waitUntil).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['another user', { id: OTHER_USER_ID, role: 'USER' } as AuthUser],
    ['an admin who is not the owner', admin],
  ])('submit: 403 for %s', async (_label, who) => {
    const { service, tx, notifications } = setup();
    await expect(service.submit(who, QUOTATION_ID, NOW)).rejects.toThrow(
      ForbiddenException,
    );
    expect(tx.quotation.updateMany).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('submit: 403 comes before 409 (a non-owner never learns the status)', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'APPROVED' }),
    );
    await expect(
      service.submit({ id: OTHER_USER_ID, role: 'USER' }, QUOTATION_ID, NOW),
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
      const { service, tx, notifications } = setup();
      tx.quotation.findUnique.mockResolvedValueOnce(stored({ status }));
      await expect(
        call(service, action, action === 'submit' ? user : admin),
      ).rejects.toThrow(ConflictException);
      expect(tx.quotation.updateMany).not.toHaveBeenCalled();
      expect(tx.activityLog.create).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    },
  );

  it.each(['submit', 'approve', 'reject'] as const)(
    '%s: 409 when the status changed between the read and the write (two clicks at once)',
    async (action) => {
      const { service, tx, notifications } = setup();
      tx.quotation.findUnique.mockResolvedValueOnce(
        stored({ status: action === 'submit' ? 'DRAFT' : 'SUBMITTED' }),
      );
      tx.quotation.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        call(service, action, action === 'submit' ? user : admin),
      ).rejects.toThrow(ConflictException);
      expect(tx.activityLog.create).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
      expect(waitUntil).not.toHaveBeenCalled();
    },
  );
});

describe('QuotationService realtime broadcasts (D18)', () => {
  beforeEach(() => waitUntil.mockClear());
  /** Waits for every after-commit job, so the broadcast has run. */
  const flush = () =>
    Promise.all(waitUntil.mock.calls.map((call) => call[0] as Promise<void>));

  it('create: broadcasts DRAFT to the owner after the transaction', async () => {
    const { service, realtime } = setup();
    const json = await service.create(user, body(), NOW);
    await flush();
    expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(USER_ID, {
      docType: 'QUOTATION',
      id: json.id,
      status: 'DRAFT',
    });
  });

  it('update: broadcasts the saved status', async () => {
    const { service, realtime } = setup();
    await service.update(user, QUOTATION_ID, body());
    await flush();
    expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(USER_ID, {
      docType: 'QUOTATION',
      id: QUOTATION_ID,
      status: 'DRAFT',
    });
  });

  it('delete: broadcasts DELETED to the owner read inside the transaction', async () => {
    const { service, realtime } = setup();
    await service.remove(user, QUOTATION_ID);
    await flush();
    expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(USER_ID, {
      docType: 'QUOTATION',
      id: QUOTATION_ID,
      status: 'DELETED',
    });
  });

  it('approve: broadcasts the new status to the owner, even when the actor is an admin', async () => {
    const { service, realtime, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    tx.quotation.findUniqueOrThrow.mockResolvedValueOnce(
      fakeQuotationRow({ status: 'APPROVED' }),
    );
    await service.approve(admin, QUOTATION_ID, NOW);
    await flush();
    expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(USER_ID, {
      docType: 'QUOTATION',
      id: QUOTATION_ID,
      status: 'APPROVED',
    });
  });

  it('does not broadcast when the change fails', async () => {
    const { service, realtime, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'APPROVED' }),
    );
    await expect(service.remove(user, QUOTATION_ID)).rejects.toThrow(
      ConflictException,
    );
    expect(waitUntil).not.toHaveBeenCalled();
    expect(realtime.broadcast).not.toHaveBeenCalled();
  });
});

describe('QuotationService template snapshot (D29)', () => {
  it('approve saves the current company template, read inside the transaction', async () => {
    const { service, tx } = setup();
    tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    await service.approve(admin, QUOTATION_ID, NOW);
    expect(tx.companySettings.findUnique).toHaveBeenCalledWith({
      where: { id: 1 },
      select: { templateConfig: true },
    });
    const data = dataOf(tx.quotation.updateMany);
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
    tx.quotation.findUnique.mockResolvedValueOnce(stored({ status: 'DRAFT' }));
    await service.submit(user, QUOTATION_ID, NOW);
    const s2 = setup();
    s2.tx.quotation.findUnique.mockResolvedValueOnce(
      stored({ status: 'SUBMITTED' }),
    );
    await s2.service.reject(admin, QUOTATION_ID, 'Wrong', NOW);
    expect(tx.companySettings.findUnique).not.toHaveBeenCalled();
    expect(s2.tx.companySettings.findUnique).not.toHaveBeenCalled();
    expect(dataOf(tx.quotation.updateMany)).not.toHaveProperty(
      'templateSnapshot',
    );
    expect(dataOf(s2.tx.quotation.updateMany)).not.toHaveProperty(
      'templateSnapshot',
    );
  });
});
