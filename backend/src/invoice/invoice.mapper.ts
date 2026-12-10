import { formatDateOnly } from '../common/index.js';
import { Prisma } from '../generated/prisma/client.js';
import type {
  InvoiceListItemResponse,
  InvoiceResponse,
} from './dto/invoice-response.dto.js';

/** What to load with an invoice so it can be mapped (no items: used by the list). */
export const invoiceListInclude = {
  createdBy: { select: { id: true, name: true } },
  approvedBy: { select: { id: true, name: true } },
  quotation: { select: { number: true } },
  // Only what paidAmount needs.
  receipts: { where: { status: 'APPROVED' }, select: { amount: true } },
} satisfies Prisma.InvoiceInclude;

/** Same, plus the lines in order (detail and create). */
export const invoiceInclude = {
  ...invoiceListInclude,
  items: { orderBy: { lineNo: 'asc' } },
} satisfies Prisma.InvoiceInclude;

export type InvoiceListRow = Prisma.InvoiceGetPayload<{
  include: typeof invoiceListInclude;
}>;
export type InvoiceRow = Prisma.InvoiceGetPayload<{
  include: typeof invoiceInclude;
}>;

/** Money leaves the API as a string with 2 decimals (docs/api.md). */
const money = (value: Prisma.Decimal): string => value.toFixed(2);

const userRef = (user: { id: string; name: string } | null) =>
  user ? { id: user.id, name: user.name } : null;

/**
 * Paid so far = sum of the APPROVED receipts. PROVISIONAL (HANDOFF): Dear has
 * not confirmed it. The D9/D15 cap counts every non-rejected receipt, so
 * `total - paidAmount` is not the maximum for a new receipt.
 */
export function paidAmountOf(
  receipts: readonly { amount: Prisma.Decimal }[],
): Prisma.Decimal {
  return receipts.reduce(
    (sum, receipt) => sum.plus(receipt.amount),
    new Prisma.Decimal(0),
  );
}

/** A database row to one row of GET /invoice (no items). */
export function toInvoiceListItem(
  row: InvoiceListRow,
): InvoiceListItemResponse {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    quotationId: row.quotationId,
    quotationNumber: row.quotation?.number ?? null,
    customerName: row.customerName,
    customerAddress: row.customerAddress,
    customerContact: row.customerContact,
    customerTaxId: row.customerTaxId,
    issueDate: formatDateOnly(row.issueDate),
    dueDate: formatDateOnly(row.dueDate),
    paymentTerms: row.paymentTerms,
    notes: row.notes,
    vatRate: money(row.vatRate),
    subtotal: money(row.subtotal),
    vatAmount: money(row.vatAmount),
    total: money(row.total),
    paidAmount: money(paidAmountOf(row.receipts)),
    createdBy: userRef(row.createdBy)!,
    approvedBy: userRef(row.approvedBy),
    approvedAt: row.approvedAt?.toISOString() ?? null,
    rejectReason: row.rejectReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** A database row to the detail JSON of docs/api.md (list fields plus the lines). */
export function toInvoice(row: InvoiceRow): InvoiceResponse {
  // Typed as a plain object (not the Swagger class) so the spread below is a plain copy.
  const listFields: Omit<InvoiceResponse, 'items'> = toInvoiceListItem(row);
  return {
    ...listFields,
    items: row.items.map((item) => ({
      lineNo: item.lineNo,
      description: item.description,
      quantity: money(item.quantity),
      unitPrice: money(item.unitPrice),
      lineTotal: money(item.lineTotal),
    })),
  };
}
