import { Injectable, NotFoundException } from '@nestjs/common';
import { paged, type Paged, pageParams } from '../common/index.js';
import type { Notification } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { NotificationListQueryDto } from './dto/notification-list-query.dto.js';
import type { NotificationResponse } from './dto/notification-response.dto.js';

export function toNotification(row: Notification): NotificationResponse {
  return {
    id: row.id,
    type: row.type,
    docType: row.docType,
    docId: row.docId,
    message: row.message,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The signed-in user's own notifications. Every query filters on userId. */
@Injectable()
export class NotificationInboxService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    query: NotificationListQueryDto,
  ): Promise<Paged<NotificationResponse>> {
    const params = pageParams(query);
    const where = { userId, ...(query.unread ? { readAt: null } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        // id breaks ties so a page never repeats or skips a row.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: params.skip,
        take: params.take,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return paged(rows.map(toNotification), total, params);
  }

  /** Idempotent: a second call keeps the first readAt. Another user's id is a 404. */
  async markRead(userId: string, id: string): Promise<NotificationResponse> {
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    const row = await this.prisma.notification.findFirst({
      where: { id, userId },
    });
    if (!row) throw new NotFoundException('Notification not found');
    return toNotification(row);
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: count };
  }
}
