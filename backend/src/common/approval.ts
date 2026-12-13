import { ConflictException, type Logger } from '@nestjs/common';
import { waitUntil } from '@vercel/functions';
import type { DocStatus, Prisma } from '../generated/prisma/client.js';

/** The approval actions, as written to activity_logs.action. */
export type ApprovalAction = 'SUBMIT' | 'APPROVE' | 'REJECT';

/**
 * Allowed status moves for quotations, invoices and receipts (D7).
 * `to` is also the NotifyEvent action (SUBMITTED, APPROVED, REJECTED).
 */
export const TRANSITIONS = {
  SUBMIT: { from: ['DRAFT', 'REJECTED'], to: 'SUBMITTED' },
  APPROVE: { from: ['SUBMITTED'], to: 'APPROVED' },
  REJECT: { from: ['SUBMITTED'], to: 'REJECTED' },
} as const satisfies Record<
  ApprovalAction,
  { from: readonly DocStatus[]; to: DocStatus }
>;

export type TransitionTarget = (typeof TRANSITIONS)[ApprovalAction]['to'];

export function canTransition(
  action: ApprovalAction,
  status: DocStatus,
): boolean {
  return (TRANSITIONS[action].from as readonly DocStatus[]).includes(status);
}

function conflict(action: ApprovalAction, status?: DocStatus): never {
  const from = TRANSITIONS[action].from.join(' or ');
  throw new ConflictException(
    status
      ? `Cannot ${action.toLowerCase()} a ${status} document; it must be ${from}`
      : `The document changed status meanwhile; ${action.toLowerCase()} needs ${from}`,
  );
}

/** 409 if `action` is not allowed from `status`. */
export function assertTransition(
  action: ApprovalAction,
  status: DocStatus,
): void {
  if (!canTransition(action, status)) conflict(action, status);
}

/** The shared approval columns (docs/schema.md) that an action writes. */
export type TransitionData = {
  status: DocStatus;
  submittedAt?: Date;
  approvedById?: string;
  approvedAt?: Date;
  rejectedById?: string | null;
  rejectedAt?: Date | null;
  rejectReason?: string | null;
  /** Set on approve only: the print template the document keeps (D29). */
  templateSnapshot?: Prisma.InputJsonValue;
};

/**
 * Submit stamps submittedAt and clears the previous rejection; approve and
 * reject record who did it and when (and why, for reject).
 */
export function transitionData(
  action: ApprovalAction,
  actorId: string,
  now: Date,
  reason?: string,
): TransitionData {
  const status = TRANSITIONS[action].to;
  switch (action) {
    case 'SUBMIT':
      return {
        status,
        submittedAt: now,
        rejectedById: null,
        rejectedAt: null,
        rejectReason: null,
      };
    case 'APPROVE':
      return { status, approvedById: actorId, approvedAt: now };
    case 'REJECT':
      return {
        status,
        rejectedById: actorId,
        rejectedAt: now,
        rejectReason: reason ?? null,
      };
  }
}

/** Any Prisma model delegate with the shared status column (tx.quotation, tx.invoice, tx.receipt). */
export type StatusUpdateDelegate = {
  updateMany(args: {
    where: { id: string; status: { in: DocStatus[] } };
    data: TransitionData;
  }): PromiseLike<{ count: number }>;
};

/**
 * Writes the move only if the row is still in an allowed `from` status, and
 * answers 409 if no row changed. Two admins clicking at once: the second
 * update matches nothing, so only one wins.
 */
export async function conditionalTransition(
  delegate: StatusUpdateDelegate,
  id: string,
  action: ApprovalAction,
  data: TransitionData,
): Promise<void> {
  const { count } = await delegate.updateMany({
    where: { id, status: { in: [...TRANSITIONS[action].from] } },
    data,
  });
  if (count === 0) conflict(action);
}

/**
 * Starts the after-commit work (LINE + email) without making the response wait
 * (D17). A failure is only logged, never thrown (D11).
 */
export function runAfterCommit(
  after: () => Promise<void>,
  logger: Pick<Logger, 'error'>,
  label: string,
): void {
  const work = Promise.resolve()
    .then(after)
    .catch((error: unknown) => {
      logger.error(
        `After-commit notifications failed (${label})`,
        error instanceof Error ? error.stack : String(error),
      );
    });
  waitUntil(work);
}
