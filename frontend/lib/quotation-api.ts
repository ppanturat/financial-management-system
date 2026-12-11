// Typed calls for /quotation (docs/api.md, Quotation). Every request goes through api().
import { api } from "@/lib/api";
import type { DocumentStatus, Paged, PersonRef } from "@/lib/invoice-api";

export type { DocumentStatus, Paged, PersonRef };

export type QuotationItem = {
  lineNo: number;
  description: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
};

/** One row of GET /quotation: everything in the detail except the items. */
export type QuotationListItem = {
  id: string;
  number: string;
  status: DocumentStatus;
  customerName: string;
  customerAddress: string | null;
  customerContact: string | null;
  customerTaxId: string | null;
  issueDate: string;
  validUntil: string;
  notes: string | null;
  vatRate: string;
  subtotal: string;
  vatAmount: string;
  total: string;
  createdBy: PersonRef;
  approvedBy: PersonRef | null;
  approvedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Response of POST, GET /:id, PUT /:id and the submit/approve/reject routes. */
export type Quotation = QuotationListItem & {
  items: QuotationItem[];
  /** Subtotal of this quotation's invoices that are not REJECTED (D22). */
  invoicedSubtotal: string;
  /** Quotation subtotal minus invoicedSubtotal, never below 0 (D22). */
  remainingSubtotal: string;
};

export type QuotationItemInput = { description: string; quantity: string; unitPrice: string };

/** Body of POST /quotation and PUT /quotation/:id. No totals: the server calculates them. */
export type QuotationInput = {
  customerName: string;
  customerAddress?: string | null;
  customerContact?: string | null;
  customerTaxId?: string | null;
  /** YYYY-MM-DD. The server uses today (Bangkok) on create, the stored date on update, when it is left out. */
  issueDate?: string;
  validUntil: string;
  vatRate: string;
  notes?: string | null;
  items: QuotationItemInput[];
};

export type QuotationListQuery = {
  page?: number;
  pageSize?: number;
  status?: DocumentStatus | "";
  search?: string;
};

export function listQuotations(query: QuotationListQuery, signal?: AbortSignal): Promise<Paged<QuotationListItem>> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  const qs = params.toString();
  return api<Paged<QuotationListItem>>(`/quotation${qs ? `?${qs}` : ""}`, { signal });
}

export function getQuotation(id: string, signal?: AbortSignal): Promise<Quotation> {
  return api<Quotation>(`/quotation/${id}`, { signal });
}

export function createQuotation(input: QuotationInput): Promise<Quotation> {
  return api<Quotation>("/quotation", { method: "POST", body: input });
}

export function updateQuotation(id: string, input: QuotationInput): Promise<Quotation> {
  return api<Quotation>(`/quotation/${id}`, { method: "PUT", body: input });
}

export function deleteQuotation(id: string): Promise<void> {
  return api<void>(`/quotation/${id}`, { method: "DELETE" });
}

export function submitQuotation(id: string): Promise<Quotation> {
  return api<Quotation>(`/quotation/${id}/submit`, { method: "PUT" });
}

export function approveQuotation(id: string): Promise<Quotation> {
  return api<Quotation>(`/quotation/${id}/approve`, { method: "PUT" });
}

export function rejectQuotation(id: string, reason: string): Promise<Quotation> {
  return api<Quotation>(`/quotation/${id}/reject`, { method: "PUT", body: { reason } });
}
