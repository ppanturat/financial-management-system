import { centsToString, toCents } from "@/lib/money";

// Arithmetic for the "from quotation" screen (D22). Display only: the server
// takes the share of the quotation subtotal and checks the cap (409 if over).

const FIVE_THOUSAND = BigInt(5000);
const TEN_THOUSAND = BigInt(10000);

/** The subtotal of an invoice that takes `percent` of a quotation subtotal (rounded half up, like the server). */
export function shareOfSubtotal(subtotal: string, percent: string): string | null {
  const s = toCents(subtotal);
  const p = toCents(percent);
  if (s === null || p === null) return null;
  return centsToString(Number((BigInt(s) * BigInt(p) + FIVE_THOUSAND) / TEN_THOUSAND));
}

/** The largest percent (2 decimals, rounded down) whose share fits in `remaining`; "100.00" if everything fits. */
export function maxPercent(subtotal: string, remaining: string): string | null {
  const s = toCents(subtotal);
  const r = toCents(remaining);
  if (s === null || r === null || s === 0) return null;
  if (r >= s) return "100.00";
  return centsToString(Number((BigInt(r) * TEN_THOUSAND) / BigInt(s)));
}
