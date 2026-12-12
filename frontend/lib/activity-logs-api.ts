// Typed calls for /activity-logs (docs/api.md, Activity logs). Admin only. Every request goes through api().
import { api } from "@/lib/api";
import type { Paged } from "@/lib/invoice-api";

export type { Paged };

export type DocType = "QUOTATION" | "INVOICE" | "RECEIPT";

export type ActivityAction =
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "SUBMIT"
  | "APPROVE"
  | "REJECT"
  | "LOGIN"
  | "USER_CREATE"
  | "USER_UPDATE";

export type ActivityLog = {
  id: string;
  /** One of ActivityAction; typed as string so a new action never breaks the page. */
  action: ActivityAction | (string & {});
  docType: DocType | null;
  docId: string | null;
  /** Current number of the document; null if there is none or it was deleted. */
  docNumber: string | null;
  actor: { id: string; name: string; email: string };
  /** JSON written by the action, e.g. `{ from, to, number, reason }`. */
  details: Record<string, unknown> | null;
  /** ISO time (UTC). */
  createdAt: string;
};

export type ActivityLogQuery = {
  page?: number;
  pageSize?: number;
  docType?: DocType | "";
  docId?: string;
  actorId?: string;
  /** Bangkok day, YYYY-MM-DD, inclusive. */
  from?: string;
  /** Bangkok day, YYYY-MM-DD, inclusive (whole day). */
  to?: string;
};

export function listActivityLogs(query: ActivityLogQuery, signal?: AbortSignal): Promise<Paged<ActivityLog>> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));
  for (const name of ["docType", "docId", "actorId", "from", "to"] as const) {
    const value = query[name];
    if (value) params.set(name, value);
  }
  const qs = params.toString();
  return api<Paged<ActivityLog>>(`/activity-logs${qs ? `?${qs}` : ""}`, { signal });
}
