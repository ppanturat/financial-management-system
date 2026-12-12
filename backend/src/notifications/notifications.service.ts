import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import {
  buildEmail,
  type DocSummary,
  SEND_TIMEOUT_MS,
  sendEmail,
  smtpConfig,
} from './email.js';
import { sendLine } from './line.js';
import { notificationMessage } from './notifications.message.js';
import type { NotifyEvent } from './notifications.types.js';

export { notificationMessage };

/** Starts LINE + email after commit. Pass it to waitUntil. */
export type AfterCommit = () => Promise<void>;

type Contact = { id: string; email: string; lineUserId: string | null };
type Send = { channel: 'email' | 'LINE'; run: () => Promise<void> };

/** Rejects after `ms`. It stops the waiting, not the work itself. */
function withTimeout(work: Promise<void>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private warnedNoSmtp = false;

  /**
   * Writes one in-app row per recipient inside the caller's transaction.
   * SUBMITTED -> all active admins. APPROVED or REJECTED -> the owner.
   * Everything the sends need is read here too, so the returned function
   * never touches the database.
   */
  async notify(
    tx: Prisma.TransactionClient,
    event: NotifyEvent,
  ): Promise<AfterCommit> {
    const { ids, contacts } = await this.recipients(tx, event);
    const message = notificationMessage(event);
    if (ids.length > 0) {
      await tx.notification.createMany({
        data: ids.map((userId) => ({
          userId,
          type: event.action,
          docType: event.docType,
          docId: event.docId,
          message,
        })),
      });
    }

    const sends = await this.prepareSends(tx, event, contacts, message);
    return async () => {
      await Promise.all(sends.map((s) => this.attempt(s, event.docNumber)));
    };
  }

  /**
   * In-app rows go to `ids`. Email and LINE go to `contacts`, the active users
   * among them (a deactivated owner still gets the in-app row).
   */
  private async recipients(
    tx: Prisma.TransactionClient,
    event: NotifyEvent,
  ): Promise<{ ids: string[]; contacts: Contact[] }> {
    const toAdmins = event.action === 'SUBMITTED';
    const contacts = await tx.user.findMany({
      where: toAdmins
        ? { role: 'ADMIN', isActive: true }
        : { id: event.ownerId, isActive: true },
      select: { id: true, email: true, lineUserId: true },
    });
    return {
      ids: toAdmins ? contacts.map((c) => c.id) : [event.ownerId],
      contacts,
    };
  }

  private async prepareSends(
    tx: Prisma.TransactionClient,
    event: NotifyEvent,
    contacts: Contact[],
    message: string,
  ): Promise<Send[]> {
    const sends: Send[] = [];

    const config = smtpConfig();
    const emails = contacts.map((c) => c.email).filter(Boolean);
    if (!config) {
      this.warnNoSmtp();
    } else if (emails.length > 0) {
      const summary = await this.summary(tx, event);
      const email = buildEmail(event, summary, config.appUrl);
      sends.push({
        channel: 'email',
        run: () => sendEmail(config, emails, email),
      });
    }

    const lineIds = contacts.flatMap((c) =>
      c.lineUserId ? [c.lineUserId] : [],
    );
    if (lineIds.length > 0) {
      sends.push({ channel: 'LINE', run: () => sendLine(lineIds, message) });
    }
    return sends;
  }

  private async summary(
    tx: Prisma.TransactionClient,
    event: NotifyEvent,
  ): Promise<DocSummary> {
    const where = { id: event.docId };
    switch (event.docType) {
      case 'QUOTATION':
        return tx.quotation.findUniqueOrThrow({
          where,
          select: { customerName: true, total: true },
        });
      case 'INVOICE':
        return tx.invoice.findUniqueOrThrow({
          where,
          select: { customerName: true, total: true },
        });
      case 'RECEIPT': {
        const receipt = await tx.receipt.findUniqueOrThrow({
          where,
          select: { customerName: true, amount: true },
        });
        return { customerName: receipt.customerName, total: receipt.amount };
      }
    }
  }

  /** Never throws: a failed or slow send is only logged (D11). */
  private async attempt(send: Send, docNumber: string): Promise<void> {
    try {
      await withTimeout(send.run(), SEND_TIMEOUT_MS);
    } catch (error) {
      this.logger.error(
        `${send.channel} notification failed for ${docNumber}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private warnNoSmtp(): void {
    if (this.warnedNoSmtp) return;
    this.warnedNoSmtp = true;
    this.logger.warn('SMTP_HOST, SMTP_USER or SMTP_PASS not set: no emails');
  }
}
