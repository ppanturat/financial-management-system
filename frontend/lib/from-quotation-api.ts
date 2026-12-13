// What the "invoice from quotation" screens need from /quotation and /invoice (docs/api.md).
// Every request goes through api().
import { api } from "@/lib/api";
import type { DocumentStatus, Invoice, Paged, PersonRef } from "@/lib/invoice-api";

export type QuotationOption = {
  id: string;
  number: string;
  status: DocumentStatus;
  customerName: string;
  issueDate: string;
  vatRate: string;
  subtotal: string;
  vatAmount: string;
  total: string;
  createdBy: PersonRef;
};

/**
 * GET /quotation/:id. `invoicedSubtotal` and `remainingSubtotal` are NOT in the API yet:
 * they are in the D22 to-do list for A (docs/DECISIONS.md). The screen shows them once they arrive.
 */
export type QuotationForInvoice = QuotationOption & {
  invoicedSubtotal?: string;
  remainingSubtotal?: string;
  items?: { lineNo: number; description: string; quantity: string; unitPrice: string; lineTotal: string }[];
};

export function listApprovedQuotations(
  query: { page: number; pageSize: number; search: string },
  signal?: AbortSignal,
): Promise<Paged<QuotationOption>> {
  const params = new URLSearchParams({
    status: "APPROVED",
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search) params.set("search", query.search);
  return api<Paged<QuotationOption>>(`/quotation?${params.toString()}`, { signal });
}

export function getQuotation(id: string, signal?: AbortSignal): Promise<QuotationForInvoice> {
  return api<QuotationForInvoice>(`/quotation/${id}`, { signal });
}

/** POST /invoice/from-quotation/:id. Leave `percent` out (or "100") to copy the whole quotation. */
export function createInvoiceFromQuotation(quotationId: string, percent?: string): Promise<Invoice> {
  return api<Invoice>(`/invoice/from-quotation/${quotationId}`, {
    method: "POST",
    body: percent ? { percent } : {},
  });
}
