import type { DocStatus, Role } from '../generated/prisma/client.js';

/** The broadcast event name (docs/api.md, Realtime). */
export const REALTIME_EVENT = 'changed';

/** The topic every admin listens to. */
export const ADMINS_TOPIC = 'admins';

/** The owner's topic. */
export const userTopic = (userId: string): string => `user:${userId}`;

export type RealtimeDocType = 'QUOTATION' | 'INVOICE' | 'RECEIPT';

/** A document status, or DELETED after a delete. */
export type RealtimeStatus = DocStatus | 'DELETED';

/** Payload of the `changed` event: ids and status only (D18). */
export type RealtimeChange = {
  docType: RealtimeDocType;
  id: string;
  status: RealtimeStatus;
};

/** Claims of the Supabase token from GET /realtime/token. */
export type RealtimeTokenClaims = {
  sub: string;
  role: 'authenticated';
  aud: 'authenticated';
  app_role: Role;
  iat: number;
  exp: number;
};
