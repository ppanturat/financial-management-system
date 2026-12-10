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
