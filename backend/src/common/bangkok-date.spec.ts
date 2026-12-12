import {
  bangkokDayEnd,
  bangkokDayStart,
  bangkokToday,
} from './bangkok-date.js';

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

describe('bangkokDayStart / bangkokDayEnd', () => {
  it('a Bangkok day runs from 17:00 UTC the day before to 17:00 UTC', () => {
    expect(bangkokDayStart('2026-12-12').toISOString()).toBe(
      '2026-12-11T17:00:00.000Z',
    );
    expect(bangkokDayEnd('2026-12-12').toISOString()).toBe(
      '2026-12-12T17:00:00.000Z',
    );
  });

  it('crosses month and year ends', () => {
    expect(bangkokDayEnd('2026-12-31').toISOString()).toBe(
      '2026-12-31T17:00:00.000Z',
    );
    expect(bangkokDayStart('2027-01-01').toISOString()).toBe(
      '2026-12-31T17:00:00.000Z',
    );
  });
});
