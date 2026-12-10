import { Prisma } from '../generated/prisma/client.js';
import { calcTotals, fitsMoney, MAX_MONEY } from './totals.js';

const money = (d: Prisma.Decimal) => d.toFixed(2);

describe('calcTotals', () => {
  it('matches the api.md example: 10000.00 + 7% VAT = 10700.00', () => {
    const t = calcTotals([{ quantity: '1', unitPrice: '10000.00' }], '7.00');
    expect(t.lines).toHaveLength(1);
    expect(money(t.lines[0].lineTotal)).toBe('10000.00');
    expect(money(t.subtotal)).toBe('10000.00');
    expect(money(t.vatRate)).toBe('7.00');
    expect(money(t.vatAmount)).toBe('700.00');
    expect(money(t.total)).toBe('10700.00');
  });

  it('numbers lines from 1 in input order', () => {
    const t = calcTotals(
      [
        { quantity: 1, unitPrice: 5 },
        { quantity: 2, unitPrice: 5 },
        { quantity: 3, unitPrice: 5 },
      ],
      7,
    );
    expect(t.lines.map((l) => l.lineNo)).toEqual([1, 2, 3]);
    expect(t.lines.map((l) => money(l.lineTotal))).toEqual([
      '5.00',
      '10.00',
      '15.00',
    ]);
  });

  it('rounds each line, so the printed lines add up to the subtotal', () => {
    // 1.50 x 0.33 = 0.495 per line. Rounded per line: 0.50 x 3 = 1.50.
    // Rounding only the sum would give 1.485 -> 1.49, and the document would not foot.
    const items = Array.from({ length: 3 }, () => ({
      quantity: '1.50',
      unitPrice: '0.33',
    }));
    const t = calcTotals(items, '0');
    expect(t.lines.map((l) => money(l.lineTotal))).toEqual([
      '0.50',
      '0.50',
      '0.50',
    ]);
    expect(money(t.subtotal)).toBe('1.50');
  });

  it('rounds half up, not half to even', () => {
    // 2.50 x 0.01 = 0.025: half up gives 0.03 (half to even would give 0.02).
    const t = calcTotals([{ quantity: '2.50', unitPrice: '0.01' }], '0');
    expect(money(t.lines[0].lineTotal)).toBe('0.03');
  });

  it('rounds VAT half up on the subtotal', () => {
    // 10.50 x 7% = 0.735 -> 0.74
    const t = calcTotals([{ quantity: '1', unitPrice: '10.50' }], '7.00');
    expect(money(t.vatAmount)).toBe('0.74');
    expect(money(t.total)).toBe('11.24');
  });

  it('handles 0% VAT and an empty list', () => {
    const t = calcTotals([{ quantity: '2', unitPrice: '50.00' }], '0.00');
    expect(money(t.vatAmount)).toBe('0.00');
    expect(money(t.total)).toBe('100.00');
    const empty = calcTotals([], '7.00');
    expect(empty.lines).toEqual([]);
    expect(money(empty.subtotal)).toBe('0.00');
    expect(money(empty.total)).toBe('0.00');
  });

  it('has no floating-point drift', () => {
    const t = calcTotals(
      [
        { quantity: '1', unitPrice: '0.10' },
        { quantity: '1', unitPrice: '0.20' },
      ],
      '0',
    );
    expect(money(t.subtotal)).toBe('0.30');
  });

  it('rounds inputs to 2 places first, so totals match what the columns will store', () => {
    // numeric(12,2) would store 1.005 as 1.01 and 7.005 as 7.01.
    const t = calcTotals([{ quantity: '1.005', unitPrice: '100' }], '7.005');
    expect(money(t.lines[0].quantity)).toBe('1.01');
    expect(money(t.lines[0].lineTotal)).toBe('101.00');
    expect(money(t.vatRate)).toBe('7.01');
    expect(money(t.vatAmount)).toBe('7.08'); // 101.00 x 7.01% = 7.0801
  });

  it('accepts strings, numbers and Decimals', () => {
    const t = calcTotals(
      [{ quantity: new Prisma.Decimal('2'), unitPrice: 12.5 }],
      new Prisma.Decimal('7'),
    );
    expect(money(t.total)).toBe('26.75');
  });

  it('handles the numeric(12,2) ceiling', () => {
    const t = calcTotals(
      [{ quantity: '1', unitPrice: '9999999999.99' }],
      '7.00',
    );
    expect(money(t.vatAmount)).toBe('700000000.00'); // 699999999.9993
    expect(money(t.total)).toBe('10699999999.99');
  });

  it('throws on a value that is not a number', () => {
    expect(() =>
      calcTotals([{ quantity: 'abc', unitPrice: '1' }], '7'),
    ).toThrow();
    expect(() =>
      calcTotals([{ quantity: '1', unitPrice: '1' }], 'x'),
    ).toThrow();
  });
});

describe('fitsMoney', () => {
  it('accepts normal totals and the largest storable subtotal without VAT', () => {
    expect(
      fitsMoney(calcTotals([{ quantity: '1', unitPrice: '10000.00' }], '7')),
    ).toBe(true);
    expect(
      fitsMoney(
        calcTotals([{ quantity: '1', unitPrice: '9999999999.99' }], '0'),
      ),
    ).toBe(true);
    expect(MAX_MONEY.toFixed(2)).toBe('9999999999.99');
  });

  it('rejects a line that overflows although both inputs are in range', () => {
    expect(
      fitsMoney(
        calcTotals([{ quantity: '9999999999.99', unitPrice: '2' }], '0'),
      ),
    ).toBe(false);
  });

  it('rejects a subtotal that overflows although every line fits', () => {
    expect(
      fitsMoney(
        calcTotals(
          [
            { quantity: '1', unitPrice: '9999999999.99' },
            { quantity: '1', unitPrice: '9999999999.99' },
          ],
          '0',
        ),
      ),
    ).toBe(false);
  });

  it('rejects a total that overflows only because of the VAT', () => {
    expect(
      fitsMoney(
        calcTotals([{ quantity: '1', unitPrice: '9999999999.99' }], '7'),
      ),
    ).toBe(false);
  });
});
