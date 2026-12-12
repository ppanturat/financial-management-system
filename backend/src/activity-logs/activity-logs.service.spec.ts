import type { PrismaService } from '../prisma/prisma.service.js';
import { ActivityLogsService } from './activity-logs.service.js';

const actor = { id: 'u1', name: 'Dear', email: 'dear@example.com' };
const at = new Date('2026-12-12T03:00:00.000Z');

const log = (patch: Record<string, unknown>) => ({
  id: 'log',
  actorId: actor.id,
  action: 'CREATE',
  docType: null,
  docId: null,
  details: null,
  createdAt: at,
  actor,
  ...patch,
});

function setup(rows: ReturnType<typeof log>[]) {
  const db = {
    activityLog: {
      count: vi.fn().mockResolvedValue(rows.length),
      findMany: vi.fn().mockResolvedValue(rows),
    },
    quotation: {
      findMany: vi.fn().mockResolvedValue([{ id: 'q1', number: 'Q-1' }]),
    },
    invoice: {
      findMany: vi.fn().mockResolvedValue([{ id: 'i1', number: 'INV-1' }]),
    },
    receipt: {
      findMany: vi.fn().mockResolvedValue([{ id: 'r1', number: 'RC-1' }]),
    },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const service = new ActivityLogsService(db as unknown as PrismaService);
  return { db, service };
}

describe('ActivityLogsService.list', () => {
  it('maps rows and looks up each document number, null when deleted', async () => {
    const { db, service } = setup([
      log({ id: 'a', docType: 'QUOTATION', docId: 'q1', action: 'SUBMIT' }),
      log({ id: 'b', docType: 'INVOICE', docId: 'i1' }),
      log({ id: 'c', docType: 'RECEIPT', docId: 'r1' }),
      log({
        id: 'd',
        docType: 'QUOTATION',
        docId: 'gone',
        action: 'DELETE',
        details: { number: 'Q-9' },
      }),
      log({ id: 'e', action: 'LOGIN' }),
    ]);

    const result = await service.list({ page: 1, pageSize: 20 });

    expect(result.total).toBe(5);
    expect(result.data.map((r) => [r.id, r.docNumber])).toEqual([
      ['a', 'Q-1'],
      ['b', 'INV-1'],
      ['c', 'RC-1'],
      ['d', null],
      ['e', null],
    ]);
    expect(result.data[0]).toEqual({
      id: 'a',
      action: 'SUBMIT',
      docType: 'QUOTATION',
      docId: 'q1',
      docNumber: 'Q-1',
      actor,
      details: null,
      createdAt: '2026-12-12T03:00:00.000Z',
    });
    expect(result.data[3].details).toEqual({ number: 'Q-9' });
    // One query per doc type, each id once.
    expect(db.quotation.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['q1', 'gone'] } },
      select: { id: true, number: true },
    });
  });

  it('skips lookups for doc types not on the page, and pages newest first', async () => {
    const { db, service } = setup([log({ action: 'LOGIN' })]);

    await service.list({ page: 3, pageSize: 10, actorId: actor.id });

    expect(db.quotation.findMany).not.toHaveBeenCalled();
    expect(db.invoice.findMany).not.toHaveBeenCalled();
    expect(db.receipt.findMany).not.toHaveBeenCalled();
    expect(db.activityLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { actorId: actor.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 20,
        take: 10,
      }),
    );
  });
});
