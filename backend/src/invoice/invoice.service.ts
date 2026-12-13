import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/index.js';
import {
  addDays,
  assertOwnerCanChange,
  assertTransition,
  bangkokToday,
  calcTotals,
  conditionalTransition,
  fitsMoney,
  SUBTOTAL_ZERO_MESSAGE,
  formatDateOnly,
  nextNumber,
  ownerChangeableWhere,
  paged,
  pageParams,
  runAfterCommit,
  statusChangedToConflict,
  toDateOnly,
  transitionData,
  TRANSITIONS,
  type ApprovalAction,
  type DocListQueryDto,
  type Paged,
  type Totals,
} from '../common/index.js';
import { Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { readTemplateSnapshot } from '../settings/template-config.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { RealtimeStatus } from '../realtime/realtime.types.js';
import type { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import type { FromQuotationDto } from './dto/from-quotation.dto.js';
import type {
  InvoiceListItemResponse,
  InvoiceResponse,
} from './dto/invoice-response.dto.js';
import type { UpdateInvoiceDto } from './dto/update-invoice.dto.js';
import {
  invoiceInclude,
  invoiceListInclude,
  toInvoice,
  toInvoiceListItem,
} from './invoice.mapper.js';
import { copyFromQuotation } from './quotation-copy.js';

/** Optional text fields: nothing, null and "" all mean "no value" and are stored as null. */
const orNull = (value?: string | null): string | null => value || null;

/** An invoice made from a quotation falls due this many days after it is issued (HANDOFF decision 1). */
const DEFAULT_DUE_DAYS = 30;
const DEFAULT_PAYMENT_TERMS = `Within ${DEFAULT_DUE_DAYS} days`;

/** Both are YYYY-MM-DD, so comparing the strings compares the days. */
function assertDueNotBeforeIssue(issueDate: string, dueDate: string): void {
  if (dueDate < issueDate) {
    throw new BadRequestException('dueDate must not be before issueDate');
  }
}

/**
 * Totals from the client's lines; 400 if any amount overflows numeric(12,2),
 * or if the subtotal is 0 (D27: one free line is fine, a document of only free lines is not).
 */
function totalsOf(dto: CreateInvoiceDto): Totals {
  const totals = calcTotals(dto.items, dto.vatRate);
  if (!fitsMoney(totals)) {
    throw new BadRequestException(
      'Amounts are too large: a line total, the subtotal or the total is above 9,999,999,999.99',
    );
  }
  if (totals.subtotal.lte(0)) {
    throw new BadRequestException(SUBTOTAL_ZERO_MESSAGE);
  }
  return totals;
}

/** The columns a create or a full update writes (everything but number, issueDate, owner and status). */
function contentData(dto: CreateInvoiceDto, totals: Totals) {
  return {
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
  };
}

/** New lines, numbered from 1, with server-calculated amounts. */
function itemRows(dto: CreateInvoiceDto, totals: Totals) {
  return totals.lines.map((line, i) => ({
    lineNo: line.lineNo,
    description: dto.items[i].description,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    lineTotal: line.lineTotal,
  }));
}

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

/** Locks the quotation row (SELECT ... FOR UPDATE) until the transaction ends. */
export async function lockQuotation(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  quotationId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "quotations" WHERE "id" = ${quotationId}::uuid FOR UPDATE`;
}

/**
 * The D22 cap: the subtotals (before VAT) of a quotation's invoices that are
 * not REJECTED may not add up to more than the quotation's own subtotal.
 * Locks the quotation row first (SELECT ... FOR UPDATE), so two requests for
 * the same quotation take turns and the second one sees the first one's
 * invoice. Call it inside the transaction that saves the invoice.
 * `excludeInvoiceId` leaves out the invoice being edited (step 4 reuses this
 * on edit and on resubmit from REJECTED).
 */
export async function assertWithinQuotationCap(
  tx: Pick<Prisma.TransactionClient, '$queryRaw' | 'invoice'>,
  quotation: { id: string; subtotal: Prisma.Decimal },
  newSubtotal: Prisma.Decimal,
  excludeInvoiceId?: string,
): Promise<void> {
  await lockQuotation(tx, quotation.id);
  const { _sum } = await tx.invoice.aggregate({
    where: {
      quotationId: quotation.id,
      status: { not: 'REJECTED' },
      ...(excludeInvoiceId ? { id: { not: excludeInvoiceId } } : {}),
    },
    _sum: { subtotal: true },
  });
  const invoiced = _sum.subtotal ?? new Prisma.Decimal(0);
  if (invoiced.plus(newSubtotal).gt(quotation.subtotal)) {
    const left = Prisma.Decimal.max(quotation.subtotal.minus(invoiced), 0);
    throw new ConflictException(
      `Only ${left.toFixed(2)} of the quotation subtotal is left to invoice (${invoiced.toFixed(2)} already invoiced), but this invoice needs ${newSubtotal.toFixed(2)}`,
    );
  }
}

@Injectable()
export class InvoiceService {
  private readonly logger = new Logger(InvoiceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  /** After commit: tells the owner and admins that this invoice changed (D18). */
  private broadcastChange(
    ownerId: string,
    id: string,
    status: RealtimeStatus,
  ): void {
    runAfterCommit(
      () =>
        this.realtime.broadcast(ownerId, { docType: 'INVOICE', id, status }),
      this.logger,
      `realtime invoice ${id} ${status}`,
    );
  }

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
    assertDueNotBeforeIssue(issueDate, dto.dueDate);
    const totals = totalsOf(dto);

    const row = await this.prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, 'INVOICE', now);
      const invoice = await tx.invoice.create({
        data: {
          number,
          issueDate: toDateOnly(issueDate),
          ...contentData(dto, totals),
          createdById: user.id,
          items: { create: itemRows(dto, totals) },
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
    this.broadcastChange(row.createdById, row.id, row.status);
    return toInvoice(row);
  }

  /**
   * POST /invoice/from-quotation/:quotationId (D22). Checks in this order: 404
   * (no such quotation), 403 (not yours, unless Admin), 409 (not APPROVED), 400
   * (the percent rounds to nothing). Then one transaction: lock the quotation
   * and check the cap (409), number, insert, log. The quotation is read before
   * the transaction because an APPROVED quotation is locked and cannot change.
   * The invoice belongs to the quotation's owner, so an Admin converting a
   * user's quotation does not take it away from them; the log names the caller.
   */
  async createFromQuotation(
    user: AuthUser,
    quotationId: string,
    dto: FromQuotationDto,
    now: Date = new Date(),
  ): Promise<InvoiceResponse> {
    const quotation = await this.prisma.quotation.findUnique({
      where: { id: quotationId },
      include: { items: { orderBy: { lineNo: 'asc' } } },
    });
    if (!quotation) throw new NotFoundException('Quotation not found');
    if (user.role !== 'ADMIN' && quotation.createdById !== user.id) {
      throw new ForbiddenException('This quotation belongs to another user');
    }
    if (quotation.status !== 'APPROVED') {
      throw new ConflictException(
        `Only an APPROVED quotation can be invoiced; this one is ${quotation.status}`,
      );
    }
    const copy = copyFromQuotation(quotation, dto.percent);
    const issueDate = bangkokToday(now);
    const dueDate = addDays(issueDate, DEFAULT_DUE_DAYS);

    const row = await this.prisma.$transaction(async (tx) => {
      await assertWithinQuotationCap(tx, quotation, copy.subtotal);
      const number = await nextNumber(tx, 'INVOICE', now);
      const invoice = await tx.invoice.create({
        data: {
          number,
          quotationId: quotation.id,
          issueDate: toDateOnly(issueDate),
          dueDate: toDateOnly(dueDate),
          paymentTerms: DEFAULT_PAYMENT_TERMS,
          notes: null,
          subtotal: copy.subtotal,
          vatRate: copy.vatRate,
          vatAmount: copy.vatAmount,
          total: copy.total,
          customerName: quotation.customerName,
          customerAddress: quotation.customerAddress,
          customerContact: quotation.customerContact,
          customerTaxId: quotation.customerTaxId,
          createdById: quotation.createdById,
          items: {
            create: copy.lines.map((line) => ({
              lineNo: line.lineNo,
              description: line.description,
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
          details: {
            number,
            quotationId: quotation.id,
            quotationNumber: quotation.number,
            percent: copy.percent,
          },
        },
      });
      return invoice;
    });
    this.broadcastChange(row.createdById, row.id, row.status);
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

  /**
   * PUT /invoice/:id: full update, items included (all lines replaced, totals
   * recalculated). Owner only (admins included), DRAFT or REJECTED only; the
   * status and reject reason are kept, and a missing issueDate keeps the
   * stored one. An invoice made from a quotation must still fit the D22 cap,
   * so the lock and the re-sum run on every save. On a REJECTED invoice that
   * is an early "would it fit?" answer; resubmit checks again.
   */
  async update(
    user: AuthUser,
    id: string,
    dto: UpdateInvoiceDto,
  ): Promise<InvoiceResponse> {
    // With an issueDate in the body the date check needs no database read.
    if (dto.issueDate) assertDueNotBeforeIssue(dto.issueDate, dto.dueDate);
    const totals = totalsOf(dto);

    const row = await this.prisma
      .$transaction(async (tx) => {
        const current = await this.findForChange(tx, user, id);
        const issueDate = dto.issueDate ?? formatDateOnly(current.issueDate);
        assertDueNotBeforeIssue(issueDate, dto.dueDate);
        if (current.quotation) {
          await assertWithinQuotationCap(
            tx,
            current.quotation,
            totals.subtotal,
            id,
          );
        }
        const invoice = await tx.invoice.update({
          where: { id, ...ownerChangeableWhere },
          data: {
            issueDate: toDateOnly(issueDate),
            ...contentData(dto, totals),
            items: { deleteMany: {}, create: itemRows(dto, totals) },
          },
          include: invoiceInclude,
        });
        await tx.activityLog.create({
          data: {
            actorId: user.id,
            action: 'UPDATE',
            docType: 'INVOICE',
            docId: id,
            details: { number: current.number },
          },
        });
        return invoice;
      })
      .catch(statusChangedToConflict('invoice'));
    this.broadcastChange(row.createdById, row.id, row.status);
    return toInvoice(row);
  }

  /**
   * DELETE /invoice/:id: owner only, DRAFT or REJECTED only. Lines go with it
   * (cascade). It cannot hit the receipt foreign key: receipts need an
   * APPROVED invoice, and an APPROVED invoice is never deletable.
   */
  async remove(user: AuthUser, id: string): Promise<void> {
    const ownerId = await this.prisma
      .$transaction(async (tx) => {
        const current = await this.findForChange(tx, user, id);
        await tx.invoice.delete({ where: { id, ...ownerChangeableWhere } });
        await tx.activityLog.create({
          data: {
            actorId: user.id,
            action: 'DELETE',
            docType: 'INVOICE',
            docId: id,
            details: { number: current.number },
          },
        });
        return current.createdById;
      })
      .catch(statusChangedToConflict('invoice'));
    this.broadcastChange(ownerId, id, 'DELETED');
  }

  /** PUT /invoice/:id/submit: owner only (admins included), DRAFT or REJECTED -> SUBMITTED. */
  submit(
    user: AuthUser,
    id: string,
    now: Date = new Date(),
  ): Promise<InvoiceResponse> {
    return this.transition(user, id, 'SUBMIT', now);
  }

  /** PUT /invoice/:id/approve: Admin (guarded in the controller), SUBMITTED -> APPROVED. Own documents too (D8). */
  approve(
    user: AuthUser,
    id: string,
    now: Date = new Date(),
  ): Promise<InvoiceResponse> {
    return this.transition(user, id, 'APPROVE', now);
  }

  /** PUT /invoice/:id/reject: Admin (guarded in the controller), SUBMITTED -> REJECTED with a reason. */
  reject(
    user: AuthUser,
    id: string,
    reason: string,
    now: Date = new Date(),
  ): Promise<InvoiceResponse> {
    return this.transition(user, id, 'REJECT', now, reason);
  }

  /**
   * One transaction: read (404, 403 for submit, 409), the D22 cap on a resubmit
   * from REJECTED (409), conditional status update (409 if someone else moved
   * it first), activity log, in-app notifications, then the fresh detail. LINE
   * and email start after commit.
   *
   * Only a resubmit from REJECTED re-checks the cap: a REJECTED invoice is not
   * in the sum, so submitting it adds its subtotal back. A DRAFT already
   * counts, and a SUBMITTED invoice cannot be edited and an APPROVED quotation
   * cannot change, so submit from DRAFT and approve add nothing.
   */
  private async transition(
    user: AuthUser,
    id: string,
    action: ApprovalAction,
    now: Date,
    reason?: string,
  ): Promise<InvoiceResponse> {
    const { row, after } = await this.prisma.$transaction(async (tx) => {
      const current = await tx.invoice.findUnique({
        where: { id },
        select: {
          number: true,
          status: true,
          createdById: true,
          quotation: { select: { id: true, subtotal: true } },
        },
      });
      if (!current) throw new NotFoundException('Invoice not found');
      if (action === 'SUBMIT' && current.createdById !== user.id) {
        throw new ForbiddenException('Only the owner can submit this invoice');
      }
      assertTransition(action, current.status);

      if (
        action === 'SUBMIT' &&
        current.status === 'REJECTED' &&
        current.quotation
      ) {
        // Lock first, then read the subtotal: a PUT of this invoice takes the
        // same lock, so once we hold it the subtotal cannot change any more.
        await lockQuotation(tx, current.quotation.id);
        const { subtotal } = await tx.invoice.findUniqueOrThrow({
          where: { id },
          select: { subtotal: true },
        });
        await assertWithinQuotationCap(tx, current.quotation, subtotal, id);
      }

      const to = TRANSITIONS[action].to;
      const data = transitionData(action, user.id, now, reason);
      // D29: an approved document keeps the template it was approved with.
      if (action === 'APPROVE')
        data.templateSnapshot = await readTemplateSnapshot(tx);
      await conditionalTransition(tx.invoice, id, action, data);
      await tx.activityLog.create({
        data: {
          actorId: user.id,
          action,
          docType: 'INVOICE',
          docId: id,
          details: {
            from: current.status,
            to,
            number: current.number,
            ...(reason !== undefined ? { reason } : {}),
          },
        },
      });
      const after = await this.notifications.notify(tx, {
        action: to,
        docType: 'INVOICE',
        docId: id,
        docNumber: current.number,
        actorId: user.id,
        ownerId: current.createdById,
        ...(reason !== undefined ? { reason } : {}),
      });
      const row = await tx.invoice.findUniqueOrThrow({
        where: { id },
        include: invoiceInclude,
      });
      return { row, after };
    });
    runAfterCommit(after, this.logger, `${action} invoice ${row.number}`);
    this.broadcastChange(row.createdById, row.id, row.status);
    return toInvoice(row);
  }

  /**
   * 404 if missing, then the shared owner and status rules (403, 409). Also
   * reads the quotation's id and subtotal for the cap; an APPROVED quotation
   * cannot change, so reading them before the lock is safe.
   */
  private async findForChange(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    id: string,
  ) {
    const current = await tx.invoice.findUnique({
      where: { id },
      select: {
        number: true,
        status: true,
        createdById: true,
        issueDate: true,
        quotation: { select: { id: true, subtotal: true } },
      },
    });
    if (!current) throw new NotFoundException('Invoice not found');
    assertOwnerCanChange(current, user);
    return current;
  }
}
