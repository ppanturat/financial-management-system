import { Prisma } from '../generated/prisma/client.js';

export type DecimalInput = string | number | Prisma.Decimal;

export interface TotalsItemInput {
  quantity: DecimalInput;
  unitPrice: DecimalInput;
}

export interface CalculatedLine {
  lineNo: number;
  quantity: Prisma.Decimal;
  unitPrice: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}

export interface Totals {
  lines: CalculatedLine[];
  subtotal: Prisma.Decimal;
  vatRate: Prisma.Decimal;
  vatAmount: Prisma.Decimal;
  total: Prisma.Decimal;
}

const round2 = (d: Prisma.Decimal): Prisma.Decimal =>
  d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

/** Same precision as the numeric(_, 2) columns, so what we compute is what gets stored. */
const dec2 = (v: DecimalInput): Prisma.Decimal => round2(new Prisma.Decimal(v));

/**
 * Totals for a quotation or invoice. The backend is the only place money is
 * calculated; anything totals-like from the client is ignored.
 *
 * - quantity, unit price and VAT rate are first rounded to 2 places (half up),
 *   like the database columns
 * - each line total = round(quantity x unit price), so printed lines add up
 * - subtotal = sum of the rounded line totals
 * - VAT = round(subtotal x rate / 100); prices exclude VAT
 * - total = subtotal + VAT
 *
 * Does not check ranges (quantity > 0, price >= 0): the DTO and the database
 * CHECK constraints do. An unparsable value throws.
 */
export function calcTotals(
  items: readonly TotalsItemInput[],
  vatRate: DecimalInput,
): Totals {
  const rate = dec2(vatRate);
  const lines = items.map((item, i): CalculatedLine => {
    const quantity = dec2(item.quantity);
    const unitPrice = dec2(item.unitPrice);
    return {
      lineNo: i + 1,
      quantity,
      unitPrice,
      lineTotal: round2(quantity.times(unitPrice)),
    };
  });
  const subtotal = lines.reduce(
    (sum, line) => sum.plus(line.lineTotal),
    new Prisma.Decimal(0),
  );
  const vatAmount = round2(subtotal.times(rate).dividedBy(100));
  return {
    lines,
    subtotal,
    vatRate: rate,
    vatAmount,
    total: subtotal.plus(vatAmount),
  };
}

/** numeric(12,2) holds 10 digits before the point. */
export const MONEY_INT_DIGITS = 10;

/** Largest value a numeric(12,2) money column can store: 9999999999.99. */
export const MAX_MONEY = new Prisma.Decimal(
  `${'9'.repeat(MONEY_INT_DIGITS)}.99`,
);

/**
 * False when any computed amount (a line total, the subtotal, the VAT or the
 * total) would overflow a numeric(12,2) column, which the database reports as
 * a bare 500. Each input can be in range while their product is not, so check
 * the results, not just the inputs.
 */
export function fitsMoney(totals: Totals): boolean {
  return [
    ...totals.lines.map((line) => line.lineTotal),
    totals.subtotal,
    totals.vatAmount,
    totals.total,
  ].every((amount) => amount.lte(MAX_MONEY));
}

/** 400 message when every line totals 0 (D27). A single line with unit price 0 is allowed. */
export const SUBTOTAL_ZERO_MESSAGE =
  'The subtotal must be above 0.00. A line may have a unit price of 0 (a free item), but not every line.';
