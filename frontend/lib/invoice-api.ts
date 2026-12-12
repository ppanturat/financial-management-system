// Typed calls for /invoice (docs/api.md, Invoice). Every request goes through api().
import { api } from "@/lib/api";
import type { DocumentStatus } from "@/components/status-badge";

export type { DocumentStatus };

export type Paged<T> = { data: T[]; total: number; page: number; pageSize: number };

export type PersonRef = { id: string; name: string };

export type InvoiceItem = {
  lineNo: number;
  description: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
};

/** One row of GET /invoice: everything in the detail except the items. */
export type InvoiceListItem = {
  id: string;
  number: string;
  status: DocumentStatus;
  quotationId: string | null;
  quotationNumber: string | null;
  customerName: string;
  customerAddress: string | null;
  customerContact: string | null;
  customerTaxId: string | null;
  issueDate: string;
  dueDate: string;
  paymentTerms: string;
  notes: string | null;
  vatRate: string;
  subtotal: string;
  vatAmount: string;
  total: string;
  /** Sum of this invoice's APPROVED receipts. */
  paidAmount: string;
  /** The most a new receipt may be: total minus the receipts that are not REJECTED (D9). */
  remainingAmount: string;
  createdBy: PersonRef;
  approvedBy: PersonRef | null;
  approvedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Response of POST, GET /:id, PUT /:id and the submit/approve/reject routes. */
export type Invoice = InvoiceListItem & { items: InvoiceItem[] };

export type InvoiceItemInput = { description: string; quantity: string; unitPrice: string };

/** Body of POST /invoice and PUT /invoice/:id. No totals: the server calculates them. */
export type InvoiceInput = {
  customerName: string;
  customerAddress?: string | null;
  customerContact?: string | null;
  customerTaxId?: string | null;
  /** YYYY-MM-DD. The server uses today (Bangkok) when it is left out. */
  issueDate?: string;
  dueDate: string;
  paymentTerms: string;
  vatRate: string;
  notes?: string | null;
  items: InvoiceItemInput[];
};

export type InvoiceListQuery = {
  page?: number;
  pageSize?: number;
  status?: DocumentStatus | "";
  search?: string;
};

export function listInvoices(query: InvoiceListQuery, signal?: AbortSignal): Promise<Paged<InvoiceListItem>> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  const qs = params.toString();
  return api<Paged<InvoiceListItem>>(`/invoice${qs ? `?${qs}` : ""}`, { signal });
}

export function getInvoice(id: string, signal?: AbortSignal): Promise<Invoice> {
  return api<Invoice>(`/invoice/${id}`, { signal });
}

export function createInvoice(input: InvoiceInput): Promise<Invoice> {
  return api<Invoice>("/invoice", { method: "POST", body: input });
}

export function updateInvoice(id: string, input: InvoiceInput): Promise<Invoice> {
  return api<Invoice>(`/invoice/${id}`, { method: "PUT", body: input });
}

export function deleteInvoice(id: string): Promise<void> {
  return api<void>(`/invoice/${id}`, { method: "DELETE" });
}

export function submitInvoice(id: string): Promise<Invoice> {
  return api<Invoice>(`/invoice/${id}/submit`, { method: "PUT" });
}

export function approveInvoice(id: string): Promise<Invoice> {
  return api<Invoice>(`/invoice/${id}/approve`, { method: "PUT" });
}

export function rejectInvoice(id: string, reason: string): Promise<Invoice> {
  return api<Invoice>(`/invoice/${id}/reject`, { method: "PUT", body: { reason } });
}
