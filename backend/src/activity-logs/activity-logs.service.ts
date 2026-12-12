import { Injectable } from '@nestjs/common';
import { paged, pageParams, type Paged } from '../common/index.js';
import type { DocType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildActivityLogWhere } from './activity-logs.filter.js';
import type {
  ActivityLogQueryDto,
  ActivityLogResponse,
} from './dto/activity-log.dto.js';

type NumberRow = { id: string; number: string };

/** `docType:docId` key for the number lookup. */
const key = (docType: DocType, docId: string) => `${docType}:${docId}`;

@Injectable()
export class ActivityLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /activity-logs: Admin only (guarded in the controller), newest first. */
  async list(query: ActivityLogQueryDto): Promise<Paged<ActivityLogResponse>> {
    const where = buildActivityLogWhere(query);
    const params = pageParams(query);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.activityLog.count({ where }),
      this.prisma.activityLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: params.skip,
        take: params.take,
        include: { actor: { select: { id: true, name: true, email: true } } },
      }),
    ]);

    const numbers = await this.docNumbers(rows);
    const data = rows.map(
      (row): ActivityLogResponse => ({
        id: row.id,
        action: row.action,
        docType: row.docType,
        docId: row.docId,
        docNumber:
          row.docType && row.docId
            ? (numbers.get(key(row.docType, row.docId)) ?? null)
            : null,
        actor: row.actor,
        details: row.details,
        createdAt: row.createdAt.toISOString(),
      }),
    );
    return paged(data, total, params);
  }

  /**
   * Current numbers of the documents on this page, one query per doc type.
   * A deleted document is simply missing, so its row gets `docNumber: null`.
   */
  private async docNumbers(
    rows: { docType: DocType | null; docId: string | null }[],
  ): Promise<Map<string, string>> {
    const ids: Record<DocType, Set<string>> = {
      QUOTATION: new Set(),
      INVOICE: new Set(),
      RECEIPT: new Set(),
    };
    for (const row of rows) {
      if (row.docType && row.docId) ids[row.docType].add(row.docId);
    }
    const select = { id: true, number: true } as const;
    const find = <T>(set: Set<string>, run: (id: string[]) => Promise<T[]>) =>
      set.size ? run([...set]) : Promise.resolve([] as T[]);

    const [quotations, invoices, receipts] = await Promise.all([
      find<NumberRow>(ids.QUOTATION, (id) =>
        this.prisma.quotation.findMany({ where: { id: { in: id } }, select }),
      ),
      find<NumberRow>(ids.INVOICE, (id) =>
        this.prisma.invoice.findMany({ where: { id: { in: id } }, select }),
      ),
      find<NumberRow>(ids.RECEIPT, (id) =>
        this.prisma.receipt.findMany({ where: { id: { in: id } }, select }),
      ),
    ]);

    const map = new Map<string, string>();
    for (const q of quotations) map.set(key('QUOTATION', q.id), q.number);
    for (const i of invoices) map.set(key('INVOICE', i.id), i.number);
    for (const r of receipts) map.set(key('RECEIPT', r.id), r.number);
    return map;
  }
}
