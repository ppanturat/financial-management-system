import { formatDateOnly } from '../common/index.js';
import { Prisma } from '../generated/prisma/client.js';
import { snapshotOf } from '../settings/template-config.js';
import type {
  QuotationListItemResponse,
  QuotationResponse,
} from './dto/quotation-response.dto.js';

/** What to load with a quotation so it can be mapped (no items: used by the list). */
export const quotationListInclude = {
  createdBy: { select: { id: true, name: true } },
  approvedBy: { select: { id: true, name: true } },
} satisfies Prisma.QuotationInclude;

/** Same, plus the lines in order and the subtotals of its non-REJECTED invoices (D22). */
export const quotationInclude = {
  ...quotationListInclude,
  items: { orderBy: { lineNo: 'asc' } },
  invoices: {
    where: { status: { not: 'REJECTED' } },
    select: { subtotal: true },
  },
} satisfies Prisma.QuotationInclude;

export type QuotationListRow = Prisma.QuotationGetPayload<{
  include: typeof quotationListInclude;
}>;
export type QuotationRow = Prisma.QuotationGetPayload<{
  include: typeof quotationInclude;
}>;

/** Money leaves the API as a string with 2 decimals (docs/api.md). */
const money = (value: Prisma.Decimal): string => value.toFixed(2);

const userRef = (user: { id: string; name: string } | null) =>
  user ? { id: user.id, name: user.name } : null;

/** A database row to one row of GET /quotation (no items). */
export function toQuotationListItem(
  row: QuotationListRow,
): QuotationListItemResponse {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    customerName: row.customerName,
    customerAddress: row.customerAddress,
    customerContact: row.customerContact,
    customerTaxId: row.customerTaxId,
    issueDate: formatDateOnly(row.issueDate),
    validUntil: formatDateOnly(row.validUntil),
    notes: row.notes,
    vatRate: money(row.vatRate),
    subtotal: money(row.subtotal),
    vatAmount: money(row.vatAmount),
    total: money(row.total),
    createdBy: userRef(row.createdBy)!,
    approvedBy: userRef(row.approvedBy),
    approvedAt: row.approvedAt?.toISOString() ?? null,
    rejectReason: row.rejectReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * A database row to the detail JSON of docs/api.md (list fields plus the lines).
 * invoicedSubtotal: sum of the subtotals of the invoices loaded by quotationInclude
 * (not REJECTED); remainingSubtotal: what is left of the quotation subtotal, never below 0 (D22).
 */
export function toQuotation(row: QuotationRow): QuotationResponse {
  // Typed as a plain object (not the Swagger class) so the spread below is a plain copy.
  const listFields: Omit<
    QuotationResponse,
    'items' | 'invoicedSubtotal' | 'remainingSubtotal' | 'templateSnapshot'
  > = toQuotationListItem(row);
  const invoiced = row.invoices.reduce(
    (sum, invoice) => sum.plus(invoice.subtotal),
    new Prisma.Decimal(0),
  );
  const remaining = Prisma.Decimal.max(
    row.subtotal.minus(invoiced),
    new Prisma.Decimal(0),
  );
  return {
    ...listFields,
    invoicedSubtotal: money(invoiced),
    remainingSubtotal: money(remaining),
    items: row.items.map((item) => ({
      lineNo: item.lineNo,
      description: item.description,
      quantity: money(item.quantity),
      unitPrice: money(item.unitPrice),
      lineTotal: money(item.lineTotal),
    })),
    templateSnapshot: snapshotOf(row.templateSnapshot),
  };
}
