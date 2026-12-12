/** POST /line/link-code response (docs/api.md, LINE). */
export type LinkCodeResponse = {
  code: string;
  expiresAt: string;
  addFriendUrl: string;
};

/** The parts of a LINE webhook body we read. Everything else is ignored. */
export type LineWebhookEvent = {
  type?: string;
  replyToken?: string;
  source?: { userId?: string };
  message?: { type?: string; text?: string };
};

export type LineWebhookBody = { events?: LineWebhookEvent[] };
