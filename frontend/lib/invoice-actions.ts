import type { User } from "@/lib/api";
import type { InvoiceListItem } from "@/lib/invoice-api";

/**
 * Which buttons to show. These mirror the backend rules (CLAUDE.md, Business rules);
 * the backend stays the real check and answers 403/409 if the UI is ever wrong.
 * - Edit, delete and submit: the owner only (admins included), DRAFT or REJECTED.
 * - Approve and reject: an admin, SUBMITTED only. An admin may approve their own (D8).
 */
export function invoiceActions(
  invoice: Pick<InvoiceListItem, "status" | "createdBy">,
  user: User | null,
) {
  const isOwner = !!user && invoice.createdBy.id === user.id;
  const isAdmin = user?.role === "ADMIN";
  const editable = invoice.status === "DRAFT" || invoice.status === "REJECTED";
  const decidable = isAdmin && invoice.status === "SUBMITTED";
  return {
    isOwner,
    canEdit: isOwner && editable,
    canDelete: isOwner && editable,
    canSubmit: isOwner && editable,
    canApprove: decidable,
    canReject: decidable,
  };
}
