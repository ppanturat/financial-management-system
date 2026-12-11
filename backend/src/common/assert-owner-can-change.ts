import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { AuthUser } from '../auth/index.js';
import type { DocStatus } from '../generated/prisma/client.js';

/** Statuses in which the owner may still edit or delete a document. */
export const OWNER_CHANGEABLE_STATUSES = [
  'DRAFT',
  'REJECTED',
] as const satisfies readonly DocStatus[];

/**
 * Edit and delete rules for quotations and invoices (see CLAUDE.md):
 * only the owner, admins included (403), and only while the document is
 * DRAFT or REJECTED (409). The caller answers 404 first if the document
 * does not exist. Ownership is checked before status, so a non-owner never
 * learns the status of someone else's document.
 */
export function assertOwnerCanChange(
  doc: { createdById: string; status: DocStatus },
  user: AuthUser,
): void {
  if (doc.createdById !== user.id) {
    throw new ForbiddenException('Only the owner can change this document');
  }
  if (
    !(OWNER_CHANGEABLE_STATUSES as readonly DocStatus[]).includes(doc.status)
  ) {
    throw new ConflictException(
      `A ${doc.status} document cannot be changed; only DRAFT or REJECTED`,
    );
  }
}
