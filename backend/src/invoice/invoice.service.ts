import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/index.js';
import {
  bangkokToday,
  calcTotals,
  fitsMoney,
  nextNumber,
  paged,
  pageParams,
  toDateOnly,
  type DocListQueryDto,
  type Paged,
} from '../common/index.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import type {
  InvoiceListItemResponse,
  InvoiceResponse,
} from './dto/invoice-response.dto.js';
import {
  invoiceInclude,
  invoiceListInclude,
  toInvoice,
  toInvoiceListItem,
} from './invoice.mapper.js';

/** Optional text fields: nothing, null and "" all mean "no value" and are stored as null. */
const orNull = (value?: string | null): string | null => value || null;

/**
 * Which invoices a list call may return. Ownership is decided first and
 * `status` and `search` only add conditions on other keys, so a filter can
 * narrow the result but never widen it past what the user may see.
 */
export function buildListWhere(
  user: AuthUser,
  query: Pick<DocListQueryDto, 'status' | 'search'>,
): Prisma.InvoiceWhereInput {
  const search = query.search?.trim();
  return {
    ...(user.role === 'ADMIN' ? {} : { createdById: user.id }),
    ...(query.status ? { status: query.status } : {}),
    ...(search
      ? {
          OR: [
            { number: { contains: search, mode: 'insensitive' } },
            { customerName: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

@Injectable()
export class InvoiceService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates a DRAFT invoice. Everything that can be rejected is checked first
   * and the transaction starts last, so the counter row lock inside
   * `nextNumber` is held for as short a time as possible. `now` is for tests.
   */
  async create(
    user: AuthUser,
    dto: CreateInvoiceDto,
    now: Date = new Date(),
  ): Promise<InvoiceResponse> {
    const issueDate = dto.issueDate ?? bangkokToday(now);
    // Both are YYYY-MM-DD, so comparing the strings compares the days.
    if (dto.dueDate < issueDate) {
      throw new BadRequestException('dueDate must not be before issueDate');
    }
    const totals = calcTotals(dto.items, dto.vatRate);
    if (!fitsMoney(totals)) {
      throw new BadRequestException(
        'Amounts are too large: a line total, the subtotal or the total is above 9,999,999,999.99',
      );
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, 'INVOICE', now);
      const invoice = await tx.invoice.create({
        data: {
          number,
          issueDate: toDateOnly(issueDate),
          dueDate: toDateOnly(dto.dueDate),
          paymentTerms: dto.paymentTerms,
          notes: orNull(dto.notes),
          subtotal: totals.subtotal,
          vatRate: totals.vatRate,
          vatAmount: totals.vatAmount,
          total: totals.total,
          customerName: dto.customerName,
          customerAddress: orNull(dto.customerAddress),
          customerContact: orNull(dto.customerContact),
          customerTaxId: orNull(dto.customerTaxId),
          createdById: user.id,
          items: {
            create: totals.lines.map((line, i) => ({
              lineNo: line.lineNo,
              description: dto.items[i].description,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              lineTotal: line.lineTotal,
            })),
          },
        },
        include: invoiceInclude,
      });
      await tx.activityLog.create({
        data: {
          actorId: user.id,
          action: 'CREATE',
          docType: 'INVOICE',
          docId: invoice.id,
          details: { number },
        },
      });
      return invoice;
    });
    return toInvoice(row);
  }

  /** GET /invoice: a User gets their own invoices, an Admin gets all of them. */
  async list(
    user: AuthUser,
    query: DocListQueryDto,
  ): Promise<Paged<InvoiceListItemResponse>> {
    const params = pageParams(query);
    const where = buildListWhere(user, query);
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: invoiceListInclude,
        // id breaks ties so a page never repeats or skips a row.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: params.skip,
        take: params.take,
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return paged(rows.map(toInvoiceListItem), total, params);
  }

  /** GET /invoice/:id: 404 if it does not exist, 403 if it is not yours (Admin sees all). */
  async get(user: AuthUser, id: string): Promise<InvoiceResponse> {
    const row = await this.prisma.invoice.findUnique({
      where: { id },
      include: invoiceInclude,
    });
    if (!row) throw new NotFoundException('Invoice not found');
    if (user.role !== 'ADMIN' && row.createdById !== user.id) {
      throw new ForbiddenException('This invoice belongs to another user');
    }
    return toInvoice(row);
  }
}
