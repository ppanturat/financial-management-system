// Typed calls for /line (docs/api.md, LINE). Every request goes through api().
import { api, type User } from "@/lib/api";

/** POST /line/link-code: a 6-character code, valid 10 minutes. */
export type LinkCode = {
  code: string;
  /** ISO 8601. */
  expiresAt: string;
  /** "" when the backend has no LINE_ADD_FRIEND_URL. */
  addFriendUrl: string;
};

export function createLinkCode(): Promise<LinkCode> {
  return api<LinkCode>("/line/link-code", { method: "POST" });
}

/** DELETE /line/link: 204. */
export function unlinkLine(): Promise<void> {
  return api<void>("/line/link", { method: "DELETE" });
}

/** GET /auth/me, to see when `lineLinked` turns true after the code is sent. */
export function getCurrentUser(signal?: AbortSignal): Promise<User> {
  return api<User>("/auth/me", { signal });
}
