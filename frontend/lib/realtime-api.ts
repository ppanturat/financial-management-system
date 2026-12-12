// Types and the typed call for realtime (docs/api.md, Realtime).
import { api } from "@/lib/api";

export type RealtimeDocType = "QUOTATION" | "INVOICE" | "RECEIPT";

/** Payload of the `changed` event: ids and status only (D18). */
export type RealtimeChange = {
  docType: RealtimeDocType;
  id: string;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "DELETED";
};

export type RealtimeToken = { token: string; expiresAt: string };

/** A Supabase token for the logged-in user, valid 1 hour. */
export function getRealtimeToken(): Promise<RealtimeToken> {
  return api("/realtime/token");
}
