import type { User } from "@/lib/api";
import type { QuotationListItem } from "@/lib/quotation-api";

/**
 * Which buttons to show. These mirror the backend rules (CLAUDE.md, Business rules);
 * the backend stays the real check and answers 403/409 if the UI is ever wrong.
 * - Edit, delete and submit: the owner only (admins included), DRAFT or REJECTED.
 * - Approve and reject: an admin, SUBMITTED only. An admin may approve their own (D8).
 * - Create invoice: APPROVED, the owner or an admin (docs/api.md, from-quotation).
 *   Whether the quotation still has room for another invoice is left to the backend (D22).
 */
export function quotationActions(
  quotation: Pick<QuotationListItem, "status" | "createdBy">,
  user: User | null,
) {
  const isOwner = !!user && quotation.createdBy.id === user.id;
  const isAdmin = user?.role === "ADMIN";
  const editable = quotation.status === "DRAFT" || quotation.status === "REJECTED";
  const decidable = isAdmin && quotation.status === "SUBMITTED";
  return {
    isOwner,
    canEdit: isOwner && editable,
    canDelete: isOwner && editable,
    canSubmit: isOwner && editable,
    canApprove: decidable,
    canReject: decidable,
    canCreateInvoice: quotation.status === "APPROVED" && (isOwner || isAdmin),
  };
}
