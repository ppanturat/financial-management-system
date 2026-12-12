import { bangkokToday } from '../common/index.js';

/** Months shown in `monthly`: the current Bangkok month and the 5 before it. */
export const DASHBOARD_MONTHS = 6;

export interface MonthRange {
  /** `YYYY-MM`, oldest first, the current Bangkok month last. */
  months: string[];
  /** First day of the oldest month, `YYYY-MM-DD` (inclusive). */
  from: string;
  /** First day of the month after the current one, `YYYY-MM-DD` (exclusive). */
  to: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM` that is `offset` months from year `y`, month `m` (1-12). */
function shift(y: number, m: number, offset: number): string {
  const index = y * 12 + (m - 1) + offset;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/**
 * The last 6 Bangkok months (D16) as `YYYY-MM`, with the date range that covers
 * them. Business dates (`issue_date`, `payment_date`) are compared to `from`
 * and `to` as plain days, so no timezone shift applies. Pass `now` in tests.
 */
export function lastMonths(now: Date = new Date()): MonthRange {
  const today = bangkokToday(now);
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const months = Array.from({ length: DASHBOARD_MONTHS }, (_, i) =>
    shift(y, m, i - (DASHBOARD_MONTHS - 1)),
  );
  return {
    months,
    from: `${months[0]}-01`,
    to: `${shift(y, m, 1)}-01`,
  };
}
