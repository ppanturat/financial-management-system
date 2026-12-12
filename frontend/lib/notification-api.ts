// Typed calls for /notifications (docs/api.md, Notifications). Every request goes through api().
import { api } from "@/lib/api";
import type { Paged } from "@/lib/invoice-api";

/** Called AppNotification because the browser already has a global `Notification`. */
export type AppNotification = {
  id: string;
  type: "SUBMITTED" | "APPROVED" | "REJECTED";
  docType: "QUOTATION" | "INVOICE" | "RECEIPT";
  docId: string;
  message: string;
  readAt: string | null;
  createdAt: string;
};

/** One page of my notifications, newest first. */
export function listNotifications(
  { page, pageSize, unread }: { page: number; pageSize: number; unread: boolean },
  signal?: AbortSignal,
): Promise<Paged<AppNotification>> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (unread) query.set("unread", "true");
  return api(`/notifications?${query}`, { signal });
}

/** How many there are (all, or unread only), without loading them. */
export async function countNotifications(unread: boolean, signal?: AbortSignal): Promise<number> {
  const { total } = await listNotifications({ page: 1, pageSize: 1, unread }, signal);
  return total;
}

export function markRead(id: string): Promise<AppNotification> {
  return api(`/notifications/${id}/read`, { method: "PUT" });
}

export function markAllRead(): Promise<{ updated: number }> {
  return api("/notifications/read-all", { method: "PUT" });
}

const documents = {
  QUOTATION: { path: "/quotations", label: "Open quotation" },
  INVOICE: { path: "/invoices", label: "Open invoice" },
  RECEIPT: { path: "/receipts", label: "Open receipt" },
} as const;

/** Where the notification's document lives, and what the link says. */
export function documentLink(n: Pick<AppNotification, "docType" | "docId">) {
  const { path, label } = documents[n.docType];
  return { href: `${path}/${n.docId}`, label };
}
