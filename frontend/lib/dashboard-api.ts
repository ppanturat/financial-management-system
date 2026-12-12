// Typed call for /dashboard (docs/api.md, Dashboard). Every request goes through api().
import { api } from "@/lib/api";
import type { DocType } from "@/lib/activity-logs-api";
import type { DocumentStatus } from "@/components/status-badge";

export type { DocType };

export type StatusCounts = Record<DocumentStatus, number>;

/** Approved sales in one Bangkok month. Money is a 2-decimal string. */
export type DashboardMonth = {
  /** YYYY-MM */
  month: string;
  /** APPROVED invoice totals by issue date. */
  invoiced: string;
  /** APPROVED receipt amounts by payment date. */
  received: string;
};

export type WaitingDocument = {
  docType: DocType;
  id: string;
  number: string;
  owner: { id: string; name: string };
  /** The amount for a receipt. */
  total: string;
  /** ISO time (UTC). */
  submittedAt: string;
};

export type Dashboard = {
  counts: { quotation: StatusCounts; invoice: StatusCounts; receipt: StatusCounts };
  /** SUBMITTED documents: everyone's for an admin, the user's own otherwise. */
  pendingApprovals: number;
  thisMonth: DashboardMonth;
  /** APPROVED invoices minus their APPROVED receipts, each never below 0. */
  unpaidBalance: string;
  /** The last 6 Bangkok months, oldest first. */
  monthly: DashboardMonth[];
  /** Admin: the 5 oldest SUBMITTED documents. Null for a USER. */
  waitingForApproval: WaitingDocument[] | null;
};

export function getDashboard(signal?: AbortSignal): Promise<Dashboard> {
  return api<Dashboard>("/dashboard", { signal });
}
