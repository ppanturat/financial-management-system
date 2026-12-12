// Typed calls for /receipt (docs/api.md, Receipt). Every request goes through api().
import type { PaymentMethod } from "@/components/pdf/types";
import { api } from "@/lib/api";
import type { DocumentStatus, Paged, PersonRef } from "@/lib/invoice-api";

export type { PaymentMethod };

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "CASH", label: "Cash" },
  { value: "CREDIT_CARD", label: "Credit card" },
];

export function methodLabel(method: PaymentMethod): string {
  return PAYMENT_METHODS.find((m) => m.value === method)?.label ?? method;
}

/** List rows and the detail have the same shape: a receipt has no lines. */
export type Receipt = {
  id: string;
  number: string;
  status: DocumentStatus;
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  customerAddress: string | null;
  customerContact: string | null;
  customerTaxId: string | null;
  receiptDate: string;
  paymentDate: string;
  amount: string;
  paymentMethod: PaymentMethod;
  transactionRef: string | null;
  receivedBy: string | null;
  createdBy: PersonRef;
  approvedBy: PersonRef | null;
  approvedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Body of PUT /receipt/:id. POST /receipt also takes `invoiceId`. */
export type ReceiptInput = {
  receiptDate?: string;
  paymentDate: string;
  amount: string;
  paymentMethod: PaymentMethod;
  transactionRef?: string | null;
  receivedBy?: string | null;
};

export type ReceiptListQuery = {
  page?: number;
  pageSize?: number;
  status?: DocumentStatus | "";
  search?: string;
  invoiceId?: string;
};

export function listReceipts(query: ReceiptListQuery, signal?: AbortSignal): Promise<Paged<Receipt>> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  if (query.invoiceId) params.set("invoiceId", query.invoiceId);
  const qs = params.toString();
  return api<Paged<Receipt>>(`/receipt${qs ? `?${qs}` : ""}`, { signal });
}

export function getReceipt(id: string, signal?: AbortSignal): Promise<Receipt> {
  return api<Receipt>(`/receipt/${id}`, { signal });
}

export function createReceipt(invoiceId: string, input: ReceiptInput): Promise<Receipt> {
  return api<Receipt>("/receipt", { method: "POST", body: { invoiceId, ...input } });
}

export function updateReceipt(id: string, input: ReceiptInput): Promise<Receipt> {
  return api<Receipt>(`/receipt/${id}`, { method: "PUT", body: input });
}

export function deleteReceipt(id: string): Promise<void> {
  return api<void>(`/receipt/${id}`, { method: "DELETE" });
}

export function submitReceipt(id: string): Promise<Receipt> {
  return api<Receipt>(`/receipt/${id}/submit`, { method: "PUT" });
}

export function approveReceipt(id: string): Promise<Receipt> {
  return api<Receipt>(`/receipt/${id}/approve`, { method: "PUT" });
}

export function rejectReceipt(id: string, reason: string): Promise<Receipt> {
  return api<Receipt>(`/receipt/${id}/reject`, { method: "PUT", body: { reason } });
}
