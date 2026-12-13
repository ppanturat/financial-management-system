import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ADMIN_ID,
  fakeInvoiceRow,
  INVOICE_ID,
  OTHER_USER_ID,
  USER_ID,
} from '../../test/invoice-fixtures.js';
import type { AuthUser } from '../auth/index.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import type { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import { buildListWhere, InvoiceService } from './invoice.service.js';

const user: AuthUser = { id: USER_ID, role: 'USER' };
const admin: AuthUser = { id: ADMIN_ID, role: 'ADMIN' };

const body = (patch: Partial<CreateInvoiceDto> = {}): CreateInvoiceDto => ({
  customerName: 'ABC Co., Ltd.',
  customerAddress: '123 Road, Bangkok',
  customerContact: '',
  customerTaxId: null,
  issueDate: '2026-12-11',
  dueDate: '2027-01-10',
  paymentTerms: 'Within 30 days',
  vatRate: '7.00',
  notes: undefined,
  items: [
    { description: 'Website design', quantity: '1', unitPrice: '10000.00' },
  ],
  ...patch,
});

/** Records what the service asks Prisma to do, in order, instead of using a database. */
function setup() {
  const order: string[] = [];
  const counterArgs: unknown[][] = [];
  const tx = {
    $queryRaw: vi.fn(async (...args: unknown[]) => {
      order.push('nextNumber');
      counterArgs.push(args);
      return [{ last_number: 1 }];
    }),
    invoice: {
      create: vi.fn(
        async (args: { data: { number: string; createdById: string } }) => {
          order.push('invoice.create');
          return fakeInvoiceRow({
            number: args.data.number,
            createdById: args.data.createdById,
          });
        },
      ),
    },
    activityLog: {
      create: vi.fn(async () => {
        order.push('activityLog.create');
      }),
    },
  };
  const prisma = {
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
    invoice: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn() },
  };
  const realtime = {
    broadcast: vi.fn(async (_ownerId: string, _change: unknown) => {}),
  };
  const service = new InvoiceService(
    prisma as unknown as PrismaService,
    { notify: vi.fn() } as unknown as NotificationsService,
    realtime as unknown as RealtimeService,
  );
  return { service, realtime, prisma, tx, order, counterArgs };
}

const createdData = (tx: ReturnType<typeof setup>['tx']) =>
  tx.invoice.create.mock.calls[0][0].data as Record<string, any>;

describe('InvoiceService.create', () => {
  it('does number, insert and log in one transaction, in that order', async () => {
    const { service, prisma, order } = setup();
    await service.create(user, body());
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'nextNumber',
      'invoice.create',
      'activityLog.create',
    ]);
  });

  it('stores server-calculated totals and the caller as owner, never client values', async () => {
    const { service, tx } = setup();
    await service.create(user, body());
    const data = createdData(tx);
    expect(data.subtotal.toFixed(2)).toBe('10000.00');
    expect(data.vatRate.toFixed(2)).toBe('7.00');
    expect(data.vatAmount.toFixed(2)).toBe('700.00');
    expect(data.total.toFixed(2)).toBe('10700.00');
    expect(data.createdById).toBe(USER_ID);
    expect(data).not.toHaveProperty('status');
    expect(data.quotationId).toBeUndefined();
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
    expect(data.dueDate.toISOString()).toBe('2027-01-10T00:00:00.000Z');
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

  it('writes a CREATE activity log naming the actor, the invoice and its number', async () => {
    const { service, tx } = setup();
    await service.create(admin, body());
    expect(tx.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: ADMIN_ID,
        action: 'CREATE',
        docType: 'INVOICE',
        docId: INVOICE_ID,
        details: { number: expect.stringMatching(/^INV-\d{8}-\d{4}$/) },
      },
    });
    expect(createdData(tx).createdById).toBe(ADMIN_ID);
  });

  it('returns the detail JSON of the saved invoice', async () => {
    const { service } = setup();
    const json = await service.create(user, body());
    expect(json).toMatchObject({
      status: 'DRAFT',
      total: '10700.00',
      paidAmount: '0.00',
      createdBy: { id: USER_ID },
    });
    expect(json.items).toHaveLength(1);
  });

  it('rejects dueDate before issueDate with 400 and starts no transaction', async () => {
    const { service, prisma } = setup();
    await expect(
      service.create(
        user,
        body({ issueDate: '2026-12-11', dueDate: '2026-12-10' }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows dueDate on the issue day', async () => {
    const { service } = setup();
    await expect(
      service.create(
        user,
        body({ issueDate: '2026-12-11', dueDate: '2026-12-11' }),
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
  it('limits a User to their own invoices and lets an Admin see all', () => {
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

  it('never lets status or search widen a User past their own invoices', () => {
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

describe('InvoiceService.list', () => {
  it('queries the right page, newest first with a stable tie-break, and returns the envelope', async () => {
    const { service, prisma } = setup();
    prisma.invoice.findMany.mockResolvedValue([fakeInvoiceRow()]);
    prisma.invoice.count.mockResolvedValue(41);

    const result = await service.list(user, {
      page: 3,
      pageSize: 10,
      status: 'DRAFT',
    });

    const args = prisma.invoice.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ createdById: USER_ID, status: 'DRAFT' });
    expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(args.skip).toBe(20);
    expect(args.take).toBe(10);
    expect(prisma.invoice.count).toHaveBeenCalledWith({ where: args.where });
    expect(result).toMatchObject({ total: 41, page: 3, pageSize: 10 });
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).not.toHaveProperty('items');
    expect(result.data[0]).toHaveProperty('paidAmount', '0.00');
  });

  it('uses the defaults and no owner filter for an Admin', async () => {
    const { service, prisma } = setup();
    prisma.invoice.findMany.mockResolvedValue([]);
    prisma.invoice.count.mockResolvedValue(0);
    const result = await service.list(admin, {});
    expect(prisma.invoice.findMany.mock.calls[0][0].where).toEqual({});
    expect(result).toEqual({ data: [], total: 0, page: 1, pageSize: 20 });
  });
});

describe('InvoiceService.get', () => {
  it('returns your own invoice', async () => {
    const { service, prisma } = setup();
    prisma.invoice.findUnique.mockResolvedValue(fakeInvoiceRow());
    const json = await service.get(user, INVOICE_ID);
    expect(json.id).toBe(INVOICE_ID);
    expect(json.items).toHaveLength(1);
  });

  it('lets an Admin read anyone’s invoice', async () => {
    const { service, prisma } = setup();
    prisma.invoice.findUnique.mockResolvedValue(
      fakeInvoiceRow({ createdById: OTHER_USER_ID }),
    );
    await expect(service.get(admin, INVOICE_ID)).resolves.toBeDefined();
  });

  it('answers 403 for another user’s invoice', async () => {
    const { service, prisma } = setup();
    prisma.invoice.findUnique.mockResolvedValue(
      fakeInvoiceRow({ createdById: OTHER_USER_ID }),
    );
    await expect(service.get(user, INVOICE_ID)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('answers 404 when it does not exist', async () => {
    const { service, prisma } = setup();
    prisma.invoice.findUnique.mockResolvedValue(null);
    await expect(service.get(user, INVOICE_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('InvoiceService.create, realtime (D18)', () => {
  it('broadcasts the new DRAFT to the owner after the transaction', async () => {
    const { service, realtime } = setup();
    const json = await service.create(user, body());
    await vi.waitFor(() =>
      expect(realtime.broadcast).toHaveBeenCalledExactlyOnceWith(USER_ID, {
        docType: 'INVOICE',
        id: json.id,
        status: 'DRAFT',
      }),
    );
  });
});
