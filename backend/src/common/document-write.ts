import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { OWNER_CHANGEABLE_STATUSES } from './assert-owner-can-change.js';

/** Extra `where` for an update or delete of a row the owner may still change (DRAFT or REJECTED); a second guard in the write itself. */
export const ownerChangeableWhere = {
  status: { in: [...OWNER_CHANGEABLE_STATUSES] },
};

/**
 * For `.catch(...)` after a transaction. Prisma answers P2025 when a
 * conditional update or delete matches no row: the status changed (e.g. a
 * submit) after we read it. That is a 409; any other error passes through.
 */
export function statusChangedToConflict(
  label: string,
): (error: unknown) => never {
  return (error) => {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new ConflictException(
        `The ${label} changed status meanwhile; only DRAFT or REJECTED can be changed`,
      );
    }
    throw error;
  };
}
