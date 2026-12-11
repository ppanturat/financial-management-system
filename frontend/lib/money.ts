// Display and arithmetic helpers for money strings like "10700.00" (docs/api.md).
// The backend is the only place money is really calculated; these are for display.

/** "10700.00" -> 1070000. Null if it is not a plain amount with at most 2 decimals. */
export function toCents(value: string): number | null {
  const m = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

/** 1070000 -> "10700.00" */
export function centsToString(cents: number): string {
  const abs = Math.abs(cents);
  const text = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}
