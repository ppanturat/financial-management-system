import type { NotifyEvent } from './notifications.types.js';

const VERB: Record<NotifyEvent['action'], string> = {
  SUBMITTED: 'submitted',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

/** The text of the in-app row, the LINE message and the email subject (docs/DESIGN.md). */
export function notificationMessage(event: NotifyEvent): string {
  const base = `${event.docNumber} was ${VERB[event.action]}`;
  return event.action === 'REJECTED' && event.reason
    ? `${base}: ${event.reason}`
    : base;
}
