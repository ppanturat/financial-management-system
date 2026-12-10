import type { Prisma } from '../generated/prisma/client.js';
import { nextNumber } from './document-number.js';

/** Stands in for the counter table: one number per (docType, day), like the real upsert. */
function fakeTx(start: Record<string, number> = {}) {
  const counters = new Map(Object.entries(start));
  const sql: string[] = [];
  const tx = {
    $queryRaw: async (
      strings: TemplateStringsArray,
      docType: string,
      day: string,
    ) => {
      sql.push(strings.join('?'));
      const key = `${docType}|${day}`;
      const next = (counters.get(key) ?? 0) + 1;
      counters.set(key, next);
      return [{ last_number: next }];
    },
  };
  return {
    tx: tx as unknown as Pick<Prisma.TransactionClient, '$queryRaw'>,
    sql,
  };
}

const NOON_BANGKOK = new Date('2026-12-11T05:00:00Z');

describe('nextNumber', () => {
  it('builds Q-, INV- and RC- numbers with the Bangkok day and 4 digits', async () => {
    const { tx } = fakeTx();
    await expect(nextNumber(tx, 'QUOTATION', NOON_BANGKOK)).resolves.toBe(
      'Q-20261211-0001',
    );
    await expect(nextNumber(tx, 'INVOICE', NOON_BANGKOK)).resolves.toBe(
      'INV-20261211-0001',
    );
    await expect(nextNumber(tx, 'RECEIPT', NOON_BANGKOK)).resolves.toBe(
      'RC-20261211-0001',
    );
  });

  it('counts per document type and per day', async () => {
    const { tx } = fakeTx();
    expect(await nextNumber(tx, 'INVOICE', NOON_BANGKOK)).toBe(
      'INV-20261211-0001',
    );
    expect(await nextNumber(tx, 'INVOICE', NOON_BANGKOK)).toBe(
      'INV-20261211-0002',
    );
    expect(await nextNumber(tx, 'QUOTATION', NOON_BANGKOK)).toBe(
      'Q-20261211-0001',
    );
    const nextDay = new Date('2026-12-12T05:00:00Z');
    expect(await nextNumber(tx, 'INVOICE', nextDay)).toBe('INV-20261212-0001');
  });

  it('takes the day from Bangkok, not UTC', async () => {
    const { tx } = fakeTx();
    // 00:30 on 11 Dec in Bangkok is still 10 Dec in UTC.
    const justAfterMidnight = new Date('2026-12-10T17:30:00Z');
    expect(await nextNumber(tx, 'INVOICE', justAfterMidnight)).toBe(
      'INV-20261211-0001',
    );
  });

  it('does not truncate past 9999', async () => {
    const { tx } = fakeTx({ 'INVOICE|2026-12-11': 9999 });
    expect(await nextNumber(tx, 'INVOICE', NOON_BANGKOK)).toBe(
      'INV-20261211-10000',
    );
  });

  it('sets updated_at in the upsert (the column has no database default)', async () => {
    const { tx, sql } = fakeTx();
    await nextNumber(tx, 'INVOICE', NOON_BANGKOK);
    expect(sql[0]).toContain('ON CONFLICT');
    expect(sql[0]).toContain('"updated_at" = now()');
    expect(sql[0]).toMatch(
      /INSERT INTO "document_counters" \([^)]*"updated_at"/,
    );
  });

  it('throws if the database returns no row', async () => {
    const tx = { $queryRaw: async () => [] } as unknown as Pick<
      Prisma.TransactionClient,
      '$queryRaw'
    >;
    await expect(nextNumber(tx, 'INVOICE', NOON_BANGKOK)).rejects.toThrow(
      'did not return a number',
    );
  });
});
