import type { DocType, Prisma } from '../generated/prisma/client.js';
import { bangkokToday } from './bangkok-date.js';

const PREFIX: Record<DocType, string> = {
  QUOTATION: 'Q',
  INVOICE: 'INV',
  RECEIPT: 'RC',
};

/**
 * Next document number, e.g. `INV-20261211-0001` (D4, D16).
 *
 * Call it inside the same transaction that creates the document, as late as
 * possible. One atomic upsert increments the counter for (type, Bangkok day):
 * a concurrent transaction waits on the row lock until this one commits, so
 * numbers never repeat. If the transaction rolls back, so does the counter
 * (no gaps). The day is the creation day, not the document's issue date.
 */
export async function nextNumber(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  docType: DocType,
  now: Date = new Date(),
): Promise<string> {
  const day = bangkokToday(now);
  // updated_at has no database default (Prisma's @updatedAt is client-side), so raw SQL must set it.
  const rows = await tx.$queryRaw<{ last_number: number }[]>`
    INSERT INTO "document_counters" ("doc_type", "date", "last_number", "updated_at")
    VALUES (${docType}::"doc_type", ${day}::date, 1, now())
    ON CONFLICT ("doc_type", "date")
    DO UPDATE SET "last_number" = "document_counters"."last_number" + 1, "updated_at" = now()
    RETURNING "last_number"`;
  if (rows.length !== 1) {
    throw new Error('document_counters did not return a number');
  }
  const seq = String(Number(rows[0].last_number)).padStart(4, '0');
  return `${PREFIX[docType]}-${day.replaceAll('-', '')}-${seq}`;
}
