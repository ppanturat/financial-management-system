import { validateSync } from 'class-validator';
import {
  formatDateOnly,
  IsDateOnly,
  isDateOnly,
  toDateOnly,
} from './date-only.js';

describe('isDateOnly', () => {
  it('accepts real dates, including a leap day', () => {
    expect(isDateOnly('2026-12-11')).toBe(true);
    expect(isDateOnly('2026-12-31')).toBe(true);
    expect(isDateOnly('2024-02-29')).toBe(true);
  });

  it('rejects days that do not exist (Date would roll them over)', () => {
    expect(isDateOnly('2026-02-30')).toBe(false);
    expect(isDateOnly('2026-02-29')).toBe(false);
    expect(isDateOnly('2026-04-31')).toBe(false);
    expect(isDateOnly('2026-13-01')).toBe(false);
    expect(isDateOnly('2026-00-10')).toBe(false);
    expect(isDateOnly('2026-12-00')).toBe(false);
  });

  it('rejects anything that is not exactly YYYY-MM-DD', () => {
    expect(isDateOnly('2026-1-5')).toBe(false);
    expect(isDateOnly('11/12/2026')).toBe(false);
    expect(isDateOnly('2026-12-11T00:00:00Z')).toBe(false);
    expect(isDateOnly(' 2026-12-11')).toBe(false);
    expect(isDateOnly('')).toBe(false);
  });

  it('rejects non-strings', () => {
    expect(isDateOnly(20261211)).toBe(false);
    expect(isDateOnly(null)).toBe(false);
    expect(isDateOnly(undefined)).toBe(false);
    expect(isDateOnly(new Date('2026-12-11'))).toBe(false);
  });

  it('rejects years before 1900 (typos, and Postgres has no year 0)', () => {
    expect(isDateOnly('0050-01-01')).toBe(false);
    expect(isDateOnly('0000-01-01')).toBe(false);
    expect(isDateOnly('1899-12-31')).toBe(false);
    expect(isDateOnly('1900-01-01')).toBe(true);
  });
});

describe('toDateOnly / formatDateOnly', () => {
  it('gives midnight UTC, so the day never depends on the server timezone', () => {
    expect(toDateOnly('2026-12-11').toISOString()).toBe(
      '2026-12-11T00:00:00.000Z',
    );
  });

  it('round-trips through formatDateOnly', () => {
    for (const day of ['2026-12-11', '2024-02-29', '2027-01-01']) {
      expect(formatDateOnly(toDateOnly(day))).toBe(day);
    }
  });

  it('throws on a value that is not a real date', () => {
    expect(() => toDateOnly('2026-02-30')).toThrow();
    expect(() => toDateOnly('nope')).toThrow();
  });
});

describe('@IsDateOnly', () => {
  class Body {
    @IsDateOnly()
    dueDate: unknown;
  }
  const check = (dueDate: unknown) => {
    const body = new Body();
    body.dueDate = dueDate;
    return validateSync(body);
  };

  it('passes a real date', () => {
    expect(check('2026-12-11')).toHaveLength(0);
  });

  it('fails an impossible date and names the field', () => {
    const errors = check('2026-02-30');
    expect(errors).toHaveLength(1);
    expect(Object.values(errors[0].constraints ?? {})[0]).toContain('dueDate');
  });

  it('fails when the value is missing', () => {
    expect(check(undefined)).toHaveLength(1);
  });
});
