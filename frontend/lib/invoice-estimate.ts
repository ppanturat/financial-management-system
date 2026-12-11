import { centsToString, toCents } from "@/lib/money";

// A preview of what the server will calculate (backend/src/common/totals.ts).
// Same rules: quantity and price have at most 2 decimals, each line is rounded
// half-up to 2 places, VAT is rounded half-up on the subtotal. BigInt keeps the
// products exact. The server's numbers always win; the form says "Estimated".

const ZERO = BigInt(0);
const FIFTY = BigInt(50);
const HUNDRED = BigInt(100);
const FIVE_THOUSAND = BigInt(5000);
const TEN_THOUSAND = BigInt(10000);

export type Estimate = {
  /** Line total per row, or null while the row is not a valid amount yet. */
  lines: (string | null)[];
  subtotal: string;
  vatAmount: string;
  total: string;
};

export function estimateTotals(
  items: { quantity: string; unitPrice: string }[],
  vatRate: string,
): Estimate {
  let subtotal = ZERO;
  const lines = items.map((item) => {
    const q = toCents(item.quantity);
    const p = toCents(item.unitPrice);
    if (q === null || p === null) return null;
    const line = (BigInt(q) * BigInt(p) + FIFTY) / HUNDRED;
    subtotal += line;
    return line;
  });
  const rate = BigInt(toCents(vatRate) ?? 0);
  const vat = (subtotal * rate + FIVE_THOUSAND) / TEN_THOUSAND;
  return {
    lines: lines.map((l) => (l === null ? null : centsToString(Number(l)))),
    subtotal: centsToString(Number(subtotal)),
    vatAmount: centsToString(Number(vat)),
    total: centsToString(Number(subtotal + vat)),
  };
}
