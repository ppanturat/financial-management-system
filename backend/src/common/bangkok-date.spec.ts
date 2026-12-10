import { bangkokToday } from './bangkok-date.js';

describe('bangkokToday', () => {
  it('uses the Bangkok calendar day (UTC+7), not the UTC day', () => {
    expect(bangkokToday(new Date('2026-12-10T16:59:59Z'))).toBe('2026-12-10');
    expect(bangkokToday(new Date('2026-12-10T17:00:00Z'))).toBe('2026-12-11');
  });

  it('rolls over month and year', () => {
    expect(bangkokToday(new Date('2026-11-30T20:00:00Z'))).toBe('2026-12-01');
    expect(bangkokToday(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
  });

  it('defaults to now and returns YYYY-MM-DD', () => {
    expect(bangkokToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
