import type { AuthUser } from '../auth/index.js';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { lastMonths } from './dashboard-months.js';
import { DashboardService } from './dashboard.service.js';

const admin: AuthUser = { id: 'admin-1', role: 'ADMIN' };
const user: AuthUser = { id: 'user-1', role: 'USER' };
// 12 Dec 2026, 10:00 Bangkok.
const now = new Date('2026-12-12T03:00:00.000Z');

type MonthRow = { month: string; sum: Prisma.Decimal | null };

function setup(
  opts: {
    invoiced?: MonthRow[];
    received?: MonthRow[];
    unpaidBalance?: Prisma.Decimal | string | null;
    waiting?: { quotation?: object[]; invoice?: object[]; receipt?: object[] };
  } = {},
) {
  const group = (rows: [string, number][]) =>
    vi
      .fn()
      .mockResolvedValue(
        rows.map(([status, n]) => ({ status, _count: { _all: n } })),
      );
  /** Each raw query, rebuilt as Prisma.Sql so the test can read its text and values. */
  const raw: Prisma.Sql[] = [];
  const db = {
    quotation: {
      groupBy: group([
        ['DRAFT', 2],
        ['SUBMITTED', 1],
      ]),
      findMany: vi.fn().mockResolvedValue(opts.waiting?.quotation ?? []),
    },
    invoice: {
      groupBy: group([
        ['SUBMITTED', 3],
        ['APPROVED', 4],
      ]),
      findMany: vi.fn().mockResolvedValue(opts.waiting?.invoice ?? []),
    },
    receipt: {
      groupBy: group([['REJECTED', 1]]),
      findMany: vi.fn().mockResolvedValue(opts.waiting?.receipt ?? []),
    },
    $queryRaw: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = Prisma.sql(strings, ...values);
      raw.push(sql);
      if (sql.text.includes('"issue_date"'))
        return Promise.resolve(opts.invoiced ?? []);
      if (sql.text.includes('"payment_date"'))
        return Promise.resolve(opts.received ?? []);
      return Promise.resolve([{ sum: opts.unpaidBalance ?? null }]);
    }),
  };
  const service = new DashboardService(db as unknown as PrismaService);
  return { db, raw, service };
}

const dec = (v: string) => new Prisma.Decimal(v);

describe('lastMonths', () => {
  it('gives the current Bangkok month and the 5 before it', () => {
    expect(lastMonths(now)).toEqual({
      months: [
        '2026-07',
        '2026-08',
        '2026-09',
        '2026-10',
        '2026-11',
        '2026-12',
      ],
      from: '2026-07-01',
      to: '2027-01-01',
    });
  });

  it('crosses the year boundary', () => {
    const range = lastMonths(new Date('2027-01-15T03:00:00.000Z'));
    expect(range.months[0]).toBe('2026-08');
    expect(range.months[5]).toBe('2027-01');
    expect(range.from).toBe('2026-08-01');
    expect(range.to).toBe('2027-02-01');
  });

  it('uses the Bangkok day, not UTC (D16)', () => {
    // 30 Nov 17:30 UTC is already 1 Dec 00:30 in Bangkok.
    const range = lastMonths(new Date('2026-11-30T17:30:00.000Z'));
    expect(range.months[5]).toBe('2026-12');
    // 30 Nov 16:59 UTC is still 30 Nov 23:59 in Bangkok.
    expect(lastMonths(new Date('2026-11-30T16:59:00.000Z')).months[5]).toBe(
      '2026-11',
    );
  });
});

describe('DashboardService.get', () => {
  it('admin: counts all documents, with no owner filter', async () => {
    const { db, raw, service } = setup();

    const result = await service.get(admin, now);

    for (const model of [db.quotation, db.invoice, db.receipt]) {
      expect(model.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ by: ['status'], where: {} }),
      );
    }
    expect(raw).toHaveLength(3);
    for (const sql of raw) {
      expect(sql.text).not.toContain('created_by');
      expect(sql.values).not.toContain(admin.id);
    }
    expect(result.counts).toEqual({
      quotation: { DRAFT: 2, SUBMITTED: 1, APPROVED: 0, REJECTED: 0 },
      invoice: { DRAFT: 0, SUBMITTED: 3, APPROVED: 4, REJECTED: 0 },
      receipt: { DRAFT: 0, SUBMITTED: 0, APPROVED: 0, REJECTED: 1 },
    });
    expect(result.pendingApprovals).toBe(4);
    expect(result.waitingForApproval).toEqual([]);
  });

  it('user: only their own documents, and no waiting list', async () => {
    const { db, raw, service } = setup();

    const result = await service.get(user, now);

    for (const model of [db.quotation, db.invoice, db.receipt]) {
      expect(model.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ where: { createdById: user.id } }),
      );
      expect(model.findMany).not.toHaveBeenCalled();
    }
    expect(raw).toHaveLength(3);
    for (const sql of raw) {
      expect(sql.text).toContain('"created_by" = $');
      expect(sql.values).toContain(user.id);
    }
    expect(result.pendingApprovals).toBe(4);
    expect(result.waitingForApproval).toBeNull();
  });

  it('sums the 6-month range and fills empty months with 0.00', async () => {
    const { raw, service } = setup({
      invoiced: [
        { month: '2026-12', sum: dec('10700') },
        { month: '2026-09', sum: dec('4280.5') },
      ],
      received: [{ month: '2026-12', sum: dec('2000') }],
    });

    const result = await service.get(admin, now);

    // Business dates are compared as days: July 1 inclusive to January 1 exclusive.
    for (const sql of raw.slice(0, 2)) {
      expect(sql.values).toContain('2026-07-01');
      expect(sql.values).toContain('2027-01-01');
      expect(sql.text).toContain(`"status" = 'APPROVED'`);
    }
    expect(result.monthly).toEqual([
      { month: '2026-07', invoiced: '0.00', received: '0.00' },
      { month: '2026-08', invoiced: '0.00', received: '0.00' },
      { month: '2026-09', invoiced: '4280.50', received: '0.00' },
      { month: '2026-10', invoiced: '0.00', received: '0.00' },
      { month: '2026-11', invoiced: '0.00', received: '0.00' },
      { month: '2026-12', invoiced: '10700.00', received: '2000.00' },
    ]);
    expect(result.thisMonth).toEqual({
      month: '2026-12',
      invoiced: '10700.00',
      received: '2000.00',
    });
  });

  it('unpaidBalance: per-invoice GREATEST in SQL, and never below 0', async () => {
    const one = setup({ unpaidBalance: dec('2280') });
    expect((await one.service.get(admin, now)).unpaidBalance).toBe('2280.00');
    expect(one.raw[2].text).toContain('GREATEST(');

    const empty = setup({ unpaidBalance: null });
    expect((await empty.service.get(admin, now)).unpaidBalance).toBe('0.00');

    const negative = setup({ unpaidBalance: dec('-5.25') });
    expect((await negative.service.get(admin, now)).unpaidBalance).toBe('0.00');
  });

  it('admin: merges the 3 types and keeps the 5 oldest SUBMITTED', async () => {
    const owner = { id: 'u2', name: 'Risa' };
    const doc = (id: string, at: string, extra: object) => ({
      id,
      number: id.toUpperCase(),
      submittedAt: new Date(at),
      createdBy: owner,
      ...extra,
    });
    const { db, service } = setup({
      waiting: {
        quotation: [
          doc('q1', '2026-12-10T01:00:00Z', { total: dec('100') }),
          doc('q2', '2026-12-12T01:00:00Z', { total: dec('200') }),
        ],
        invoice: [
          doc('i1', '2026-12-09T01:00:00Z', { total: dec('4280') }),
          doc('i2', '2026-12-11T01:00:00Z', { total: dec('300') }),
          doc('i3', '2026-12-12T02:00:00Z', { total: dec('400') }),
        ],
        receipt: [doc('r1', '2026-12-10T02:00:00Z', { amount: dec('2000') })],
      },
    });

    const result = await service.get(admin, now);

    expect(db.invoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'SUBMITTED' },
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        take: 5,
      }),
    );
    expect(result.waitingForApproval?.map((d) => d.id)).toEqual([
      'i1',
      'q1',
      'r1',
      'i2',
      'q2',
    ]);
    expect(result.waitingForApproval?.[2]).toEqual({
      docType: 'RECEIPT',
      id: 'r1',
      number: 'R1',
      owner,
      total: '2000.00',
      submittedAt: '2026-12-10T02:00:00.000Z',
    });
  });
});
