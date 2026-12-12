import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/index.js';
import {
  type DocStatus,
  type DocType,
  Prisma,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lastMonths } from './dashboard-months.js';
import type {
  DashboardMonthResponse,
  DashboardResponse,
  DashboardWaitingResponse,
  StatusCountsResponse,
} from './dto/dashboard.response.js';

/** Rows in the admin's "Waiting for approval" list. */
export const WAITING_LIMIT = 5;

type Amount = Prisma.Decimal | string | number | null | undefined;
type MonthRow = { month: string; sum: Amount };
type StatusGroup = { status: DocStatus; _count: { _all: number } };

const money = (value: Amount): string =>
  new Prisma.Decimal(value ?? 0).toFixed(2);

function statusCounts(groups: StatusGroup[]): StatusCountsResponse {
  const counts = { DRAFT: 0, SUBMITTED: 0, APPROVED: 0, REJECTED: 0 };
  for (const g of groups) counts[g.status] = g._count._all;
  return counts;
}

const ownerSelect = { createdBy: { select: { id: true, name: true } } };
const waitingArgs = {
  where: { status: 'SUBMITTED' as const },
  orderBy: [{ submittedAt: 'asc' as const }, { id: 'asc' as const }],
  take: WAITING_LIMIT,
};

/**
 * GET /dashboard (spec section 9, D28). Read-only.
 * An admin sees every document; a USER only rows with `created_by` = their id
 * (receipts belong to the invoice owner, D25). Sums use APPROVED documents only.
 * Everything is counted or summed in the database; no table is loaded whole.
 */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async get(
    user: AuthUser,
    now: Date = new Date(),
  ): Promise<DashboardResponse> {
    const isAdmin = user.role === 'ADMIN';
    const owner = isAdmin ? {} : { createdById: user.id };
    const ownerSql = (column: Prisma.Sql) =>
      isAdmin ? Prisma.empty : Prisma.sql`AND ${column} = ${user.id}::uuid`;
    const range = lastMonths(now);
    const countArgs = {
      by: ['status' as const],
      where: owner,
      _count: { _all: true as const },
    };

    const [
      quotations,
      invoices,
      receipts,
      invoiced,
      received,
      unpaidBalance,
      waiting,
    ] = await Promise.all([
      this.prisma.quotation.groupBy(countArgs),
      this.prisma.invoice.groupBy(countArgs),
      this.prisma.receipt.groupBy(countArgs),
      this.prisma.$queryRaw<MonthRow[]>`
          SELECT to_char("issue_date", 'YYYY-MM') AS "month", SUM("total") AS "sum"
          FROM "invoices"
          WHERE "status" = 'APPROVED' AND "issue_date" >= ${range.from}::date AND "issue_date" < ${range.to}::date
          ${ownerSql(Prisma.sql`"created_by"`)}
          GROUP BY 1`,
      this.prisma.$queryRaw<MonthRow[]>`
          SELECT to_char("payment_date", 'YYYY-MM') AS "month", SUM("amount") AS "sum"
          FROM "receipts"
          WHERE "status" = 'APPROVED' AND "payment_date" >= ${range.from}::date AND "payment_date" < ${range.to}::date
          ${ownerSql(Prisma.sql`"created_by"`)}
          GROUP BY 1`,
      this.prisma.$queryRaw<{ sum: Amount }[]>`
          SELECT SUM(GREATEST(i."total" - COALESCE((
            SELECT SUM(r."amount") FROM "receipts" r
            WHERE r."invoice_id" = i."id" AND r."status" = 'APPROVED'
          ), 0), 0)) AS "sum"
          FROM "invoices" i
          WHERE i."status" = 'APPROVED'
          ${ownerSql(Prisma.sql`i."created_by"`)}`,
      isAdmin ? this.oldestSubmitted() : Promise.resolve(null),
    ]);

    const counts = {
      quotation: statusCounts(quotations as StatusGroup[]),
      invoice: statusCounts(invoices as StatusGroup[]),
      receipt: statusCounts(receipts as StatusGroup[]),
    };
    const byMonth = (rows: MonthRow[]) =>
      new Map(rows.map((r) => [r.month, money(r.sum)]));
    const invoicedBy = byMonth(invoiced);
    const receivedBy = byMonth(received);
    const monthly: DashboardMonthResponse[] = range.months.map((month) => ({
      month,
      invoiced: invoicedBy.get(month) ?? '0.00',
      received: receivedBy.get(month) ?? '0.00',
    }));
    // GREATEST already keeps each invoice at 0 or more; this guards the empty (NULL) sum too.
    const left = Prisma.Decimal.max(
      0,
      new Prisma.Decimal(unpaidBalance[0]?.sum ?? 0),
    );

    return {
      counts,
      pendingApprovals:
        counts.quotation.SUBMITTED +
        counts.invoice.SUBMITTED +
        counts.receipt.SUBMITTED,
      thisMonth: monthly[monthly.length - 1],
      unpaidBalance: left.toFixed(2),
      monthly,
      waitingForApproval: waiting,
    };
  }

  /** The 5 oldest SUBMITTED documents of any type: 5 per table, then merged. */
  private async oldestSubmitted(): Promise<DashboardWaitingResponse[]> {
    const select = {
      id: true,
      number: true,
      submittedAt: true,
      ...ownerSelect,
    };
    const [quotations, invoices, receipts] = await Promise.all([
      this.prisma.quotation.findMany({
        ...waitingArgs,
        select: { ...select, total: true },
      }),
      this.prisma.invoice.findMany({
        ...waitingArgs,
        select: { ...select, total: true },
      }),
      this.prisma.receipt.findMany({
        ...waitingArgs,
        select: { ...select, amount: true },
      }),
    ]);
    const tag =
      (docType: DocType) =>
      (r: {
        id: string;
        number: string;
        submittedAt: Date | null;
        createdBy: { id: string; name: string };
        total?: Amount;
        amount?: Amount;
      }) => ({
        docType,
        id: r.id,
        number: r.number,
        owner: r.createdBy,
        total: money(r.total ?? r.amount),
        submittedAt: r.submittedAt,
      });
    return [
      ...quotations.map(tag('QUOTATION')),
      ...invoices.map(tag('INVOICE')),
      ...receipts.map(tag('RECEIPT')),
    ]
      .sort(
        (a, b) =>
          (a.submittedAt?.getTime() ?? 0) - (b.submittedAt?.getTime() ?? 0) ||
          a.id.localeCompare(b.id),
      )
      .slice(0, WAITING_LIMIT)
      .map((d) => ({ ...d, submittedAt: d.submittedAt?.toISOString() ?? '' }));
  }
}
