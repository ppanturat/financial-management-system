import { BadRequestException } from '@nestjs/common';
import { calcTotals } from '../common/index.js';
import { Prisma } from '../generated/prisma/client.js';

/** What the copy needs from an APPROVED quotation with its lines. */
export interface QuotationForCopy {
  number: string;
  vatRate: Prisma.Decimal;
  subtotal: Prisma.Decimal;
  vatAmount: Prisma.Decimal;
  total: Prisma.Decimal;
  items: readonly {
    lineNo: number;
    description: string;
    quantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
  }[];
}

export interface CopiedLine {
  lineNo: number;
  description: string;
  quantity: Prisma.Decimal;
  unitPrice: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}

/** The lines and amounts of the new invoice. `percent` is the share used, e.g. `"40.00"`. */
export interface QuotationCopy {
  percent: string;
  lines: CopiedLine[];
  subtotal: Prisma.Decimal;
  vatRate: Prisma.Decimal;
  vatAmount: Prisma.Decimal;
  total: Prisma.Decimal;
}

const HUNDRED = new Prisma.Decimal(100);

/**
 * Lines and amounts for an invoice made from an approved quotation (D22).
 *
 * - No percent, or 100: an exact copy. Lines and amounts are taken as stored,
 *   not recalculated, so the invoice equals the quotation to the cent.
 * - Below 100: one line "N.NN% of quotation <number>", quantity 1, priced at
 *   that share of the quotation subtotal (rounded half up to 2 places). VAT
 *   comes from the quotation's rate through `calcTotals`.
 *
 * Pure: no database. A share that rounds to 0.00 is a 400, because an invoice
 * for nothing is a mistake.
 */
export function copyFromQuotation(
  quotation: QuotationForCopy,
  percent?: string | null,
): QuotationCopy {
  const share = new Prisma.Decimal(percent ?? '100');
  if (share.lte(0) || share.gt(HUNDRED)) {
    throw new BadRequestException('percent must be above 0 and at most 100');
  }

  if (share.eq(HUNDRED)) {
    return {
      percent: share.toFixed(2),
      lines: [...quotation.items]
        .sort((a, b) => a.lineNo - b.lineNo)
        .map((item) => ({
          lineNo: item.lineNo,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
        })),
      subtotal: quotation.subtotal,
      vatRate: quotation.vatRate,
      vatAmount: quotation.vatAmount,
      total: quotation.total,
    };
  }

  const unitPrice = quotation.subtotal
    .times(share)
    .dividedBy(HUNDRED)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  if (unitPrice.lte(0)) {
    throw new BadRequestException(
      `${share.toFixed(2)}% of the quotation subtotal rounds to 0.00; use a larger percent`,
    );
  }
  const totals = calcTotals([{ quantity: 1, unitPrice }], quotation.vatRate);
  return {
    percent: share.toFixed(2),
    lines: totals.lines.map((line) => ({
      lineNo: line.lineNo,
      description: `${share.toFixed(2)}% of quotation ${quotation.number}`,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
    })),
    subtotal: totals.subtotal,
    vatRate: totals.vatRate,
    vatAmount: totals.vatAmount,
    total: totals.total,
  };
}
