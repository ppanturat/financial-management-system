import { createTransport } from 'nodemailer';
import { notificationMessage } from './notifications.message.js';
import type { NotifyEvent } from './notifications.types.js';

/** D17: each channel gets 5 s. */
export const SEND_TIMEOUT_MS = 5000;

export type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  appUrl?: string;
};

/** What the email shows about the document: the total (receipt: the amount). */
export type DocSummary = {
  customerName: string;
  total: { toFixed(decimals: number): string };
};

export type Email = { subject: string; text: string };

const LABEL: Record<NotifyEvent['docType'], string> = {
  QUOTATION: 'Quotation',
  INVOICE: 'Invoice',
  RECEIPT: 'Receipt',
};

const PATH: Record<NotifyEvent['docType'], string> = {
  QUOTATION: 'quotations',
  INVOICE: 'invoices',
  RECEIPT: 'receipts',
};

/** Null (email is skipped) unless SMTP_HOST, SMTP_USER and SMTP_PASS are all set. */
export function smtpConfig(
  env: NodeJS.ProcessEnv = process.env,
): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;
  return {
    host,
    port: Number(env.SMTP_PORT) || 465,
    user,
    pass,
    from: env.MAIL_FROM?.trim() || user,
    appUrl: env.APP_URL?.trim().replace(/\/+$/, '') || undefined,
  };
}

/** Plain-text subject and body. The link is left out if APP_URL is not set. */
export function buildEmail(
  event: NotifyEvent,
  summary: DocSummary,
  appUrl?: string,
): Email {
  const money = Number(summary.total.toFixed(2)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const lines = [
    `${notificationMessage({ ...event, reason: undefined })}.`,
    '',
    `Document: ${LABEL[event.docType]} ${event.docNumber}`,
    `Customer: ${summary.customerName}`,
    `${event.docType === 'RECEIPT' ? 'Amount' : 'Total'}: THB ${money}`,
  ];
  if (event.action === 'REJECTED' && event.reason) {
    lines.push(`Reason: ${event.reason}`);
  }
  if (appUrl) {
    lines.push('', `Open it: ${appUrl}/${PATH[event.docType]}/${event.docId}`);
  }
  return {
    subject: notificationMessage({ ...event, reason: undefined }),
    text: lines.join('\n'),
  };
}

/** One message to all recipients. A new connection each time: serverless has no lasting pool. */
export async function sendEmail(
  config: SmtpConfig,
  to: string[],
  email: Email,
): Promise<void> {
  const transport = createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: SEND_TIMEOUT_MS,
    greetingTimeout: SEND_TIMEOUT_MS,
    socketTimeout: SEND_TIMEOUT_MS,
  });
  await transport.sendMail({ from: config.from, to, ...email });
}
