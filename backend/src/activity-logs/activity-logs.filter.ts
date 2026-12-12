import { BadRequestException } from '@nestjs/common';
import { bangkokDayEnd, bangkokDayStart } from '../common/index.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ActivityLogQueryDto } from './dto/activity-log.dto.js';

/**
 * The Prisma `where` for GET /activity-logs. `from` and `to` are Bangkok days
 * (D16); `to` includes its whole day. 400 if `from` is after `to`.
 */
export function buildActivityLogWhere(
  query: Pick<
    ActivityLogQueryDto,
    'docType' | 'docId' | 'actorId' | 'from' | 'to'
  >,
): Prisma.ActivityLogWhereInput {
  const { docType, docId, actorId, from, to } = query;
  // Both are YYYY-MM-DD, so string order is date order.
  if (from && to && from > to) {
    throw new BadRequestException('from must be on or before to');
  }
  const where: Prisma.ActivityLogWhereInput = {};
  if (docType) where.docType = docType;
  if (docId) where.docId = docId;
  if (actorId) where.actorId = actorId;
  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: bangkokDayStart(from) } : {}),
      ...(to ? { lt: bangkokDayEnd(to) } : {}),
    };
  }
  return where;
}
