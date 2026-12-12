const BANGKOK_DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Today's business date in Asia/Bangkok as `YYYY-MM-DD` (D16).
 * Timestamps stay in UTC; only business dates (number prefix, counter day,
 * default document dates) use this. Pass `now` in tests.
 */
export function bangkokToday(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    BANGKOK_DATE.formatToParts(now).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The instant a Bangkok business day starts (00:00 at UTC+7), for filtering
 * UTC timestamps by a `YYYY-MM-DD` day (D16). Bangkok has no daylight saving.
 * Expects a date already checked by `isDateOnly`.
 */
export function bangkokDayStart(date: string): Date {
  return new Date(`${date}T00:00:00.000+07:00`);
}

/** The instant the next Bangkok day starts: use with `lt` so the whole day is included. */
export function bangkokDayEnd(date: string): Date {
  return new Date(bangkokDayStart(date).getTime() + DAY_MS);
}
