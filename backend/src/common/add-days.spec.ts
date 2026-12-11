import { addDays } from './add-days.js';

describe('addDays', () => {
  it('adds days inside a month', () => {
    expect(addDays('2026-12-11', 30)).toBe('2027-01-10');
    expect(addDays('2026-12-01', 5)).toBe('2026-12-06');
  });

  it('rolls over the end of a month and of a year', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('knows February: 28 days in 2026, 29 in the leap year 2028', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-02-28', 2)).toBe('2028-03-01');
  });

  it('returns the same day for 0', () => {
    expect(addDays('2026-12-11', 0)).toBe('2026-12-11');
  });

  it('goes back for a negative number of days', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('counts calendar days across a daylight-saving change', () => {
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02');
  });

  it('throws for a date that does not exist or is not YYYY-MM-DD', () => {
    expect(() => addDays('2026-02-30', 1)).toThrow();
    expect(() => addDays('11/12/2026', 1)).toThrow();
    expect(() => addDays('', 1)).toThrow();
  });

  it('throws when days is not a whole number', () => {
    expect(() => addDays('2026-12-11', 1.5)).toThrow('whole number');
    expect(() => addDays('2026-12-11', Number.NaN)).toThrow('whole number');
    expect(() => addDays('2026-12-11', Infinity)).toThrow('whole number');
  });

  it('throws when the result is outside the supported years', () => {
    expect(() => addDays('1900-01-01', -1)).toThrow(RangeError);
    expect(() => addDays('9999-12-31', 1)).toThrow(RangeError);
    expect(() => addDays('2026-12-11', 1e12)).toThrow(RangeError);
  });
});
