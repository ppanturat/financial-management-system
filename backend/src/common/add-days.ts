import { formatDateOnly, isDateOnly, toDateOnly } from './date-only.js';

/**
 * A `YYYY-MM-DD` day plus a whole number of days (negative goes back), as
 * `YYYY-MM-DD`. It works on the calendar day in UTC, so the server's timezone
 * and daylight saving never move the result. Throws for a date that is not
 * real, for days that are not a whole number, and for a result outside the
 * years `isDateOnly` accepts (1900 to 9999).
 */
export function addDays(date: string, days: number): string {
  if (!Number.isSafeInteger(days)) {
    throw new Error(`days must be a whole number: ${days}`);
  }
  const result = toDateOnly(date);
  result.setUTCDate(result.getUTCDate() + days);
  // A huge offset makes the Date invalid, and formatting it would throw.
  const formatted = Number.isNaN(result.getTime())
    ? ''
    : formatDateOnly(result);
  if (!isDateOnly(formatted)) {
    throw new RangeError(
      `${date} plus ${days} days is outside the supported dates`,
    );
  }
  return formatted;
}
