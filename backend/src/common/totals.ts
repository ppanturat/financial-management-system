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
