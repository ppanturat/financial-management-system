import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { NotifyEvent } from './notifications.types.js';

/** Starts LINE + email after commit. Pass it to waitUntil. */
export type AfterCommit = () => Promise<void>;

const VERB: Record<NotifyEvent['action'], string> = {
  SUBMITTED: 'submitted',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

export function notificationMessage(event: NotifyEvent): string {
  const base = `${event.docNumber} was ${VERB[event.action]}`;
  return event.action === 'REJECTED' && event.reason
    ? `${base}: ${event.reason}`
    : base;
}

@Injectable()
export class NotificationsService {
  /**
   * Writes one in-app row per recipient inside the caller's transaction.
   * SUBMITTED -> all active admins. APPROVED or REJECTED -> the owner.
   */
  async notify(
    tx: Prisma.TransactionClient,
    event: NotifyEvent,
  ): Promise<AfterCommit> {
    const recipientIds = await this.recipients(tx, event);
    if (recipientIds.length > 0) {
      const message = notificationMessage(event);
      await tx.notification.createMany({
        data: recipientIds.map((userId) => ({
          userId,
          type: event.action,
          docType: event.docType,
          docId: event.docId,
          message,
        })),
      });
    }
    // TODO(Saturday): send LINE (if linked) + email in parallel, 5 s timeout each.
    return async () => {};
  }

  private async recipients(
    tx: Prisma.TransactionClient,
    event: NotifyEvent,
  ): Promise<string[]> {
    if (event.action !== 'SUBMITTED') return [event.ownerId];
    const admins = await tx.user.findMany({
      where: { role: 'ADMIN', isActive: true },
      select: { id: true },
    });
    return admins.map((a) => a.id);
  }
}
