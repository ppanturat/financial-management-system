import { validateSync } from 'class-validator';
import { IsDecimalString, isDecimalString } from './decimal-string.js';

const money = { intDigits: 10 };
const positive = { intDigits: 10, minExclusive: true };
const rate = { intDigits: 3, max: '100' };

describe('isDecimalString', () => {
  it('accepts whole numbers and up to 2 decimals', () => {
    for (const v of ['0', '10', '10.5', '10.50', '0.01', '007']) {
      expect(isDecimalString(v, money)).toBe(true);
    }
  });

  it('accepts exactly the numeric(12,2) maximum and nothing above it', () => {
    expect(isDecimalString('9999999999.99', money)).toBe(true);
    expect(isDecimalString('10000000000', money)).toBe(false);
    expect(isDecimalString('10000000000.00', money)).toBe(false);
  });

  it('rejects a third decimal instead of rounding it', () => {
    expect(isDecimalString('10.505', money)).toBe(false);
    expect(isDecimalString('0.001', money)).toBe(false);
  });

  it('rejects signs, exponents, spaces and half-written numbers', () => {
    for (const v of ['-1', '+1', '1e3', ' 1', '1 ', '1.', '.5', '', '1,000']) {
      expect(isDecimalString(v, money)).toBe(false);
    }
  });

  it('rejects JSON numbers and other non-strings (floats drift)', () => {
    expect(isDecimalString(10.5, money)).toBe(false);
    expect(isDecimalString(null, money)).toBe(false);
    expect(isDecimalString(undefined, money)).toBe(false);
  });

  it('minExclusive: zero is not allowed, the smallest step is', () => {
    expect(isDecimalString('0', positive)).toBe(false);
    expect(isDecimalString('0.00', positive)).toBe(false);
    expect(isDecimalString('0.01', positive)).toBe(true);
  });

  it('max: a VAT rate stops at 100', () => {
    expect(isDecimalString('7', rate)).toBe(true);
    expect(isDecimalString('100.00', rate)).toBe(true);
    expect(isDecimalString('100.01', rate)).toBe(false);
    expect(isDecimalString('101', rate)).toBe(false);
    expect(isDecimalString('1000', rate)).toBe(false);
  });
});

describe('@IsDecimalString', () => {
  class Line {
    @IsDecimalString(positive)
    quantity: unknown;
  }
  const check = (quantity: unknown) => {
    const line = new Line();
    line.quantity = quantity;
    return validateSync(line);
  };

  it('passes a valid value', () => {
    expect(check('2.50')).toHaveLength(0);
  });

  it('fails an invalid value with a message naming the field and the rule', () => {
    const errors = check('0');
    expect(errors).toHaveLength(1);
    const message = Object.values(errors[0].constraints ?? {})[0];
    expect(message).toContain('quantity');
    expect(message).toContain('greater than 0');
    expect(message).toContain('2 decimals');
  });

  it('fails when the value is missing', () => {
    expect(check(undefined)).toHaveLength(1);
  });
});
