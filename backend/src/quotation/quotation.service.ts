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
  assertOwnerCanChange,
  assertTransition,
  bangkokToday,
  calcTotals,
  conditionalTransition,
  fitsMoney,
  SUBTOTAL_ZERO_MESSAGE,
  formatDateOnly,
  nextNumber,
  OWNER_CHANGEABLE_STATUSES,
  paged,
  pageParams,
  runAfterCommit,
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
import type {
  CreateQuotationDto,
  UpdateQuotationDto,
} from './dto/create-quotation.dto.js';
import type {
  QuotationListItemResponse,
  QuotationResponse,
} from './dto/quotation-response.dto.js';
import {
  quotationInclude,
  quotationListInclude,
  toQuotation,
  toQuotationListItem,
} from './quotation.mapper.js';

/** Optional text fields: nothing, null and "" all mean "no value" and are stored as null. */
const orNull = (value?: string | null): string | null => value || null;

/** Both are YYYY-MM-DD, so comparing the strings compares the days. */
function assertValidUntil(issueDate: string, validUntil: string): void {
  if (validUntil < issueDate) {
    throw new BadRequestException('validUntil must not be before issueDate');
  }
}

/**
 * Totals from the client's lines; 400 if any amount overflows numeric(12,2),
 * or if the subtotal is 0 (D27: one free line is fine, a document of only free lines is not).
 */
function totalsOf(dto: CreateQuotationDto): Totals {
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

/** The columns a create or a full update writes (everything but number, owner and status). */
function contentData(dto: CreateQuotationDto, totals: Totals) {
  return {
    validUntil: toDateOnly(dto.validUntil),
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
function itemRows(dto: CreateQuotationDto, totals: Totals) {
  return totals.lines.map((line, i) => ({
    lineNo: line.lineNo,
    description: dto.items[i].description,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    lineTotal: line.lineTotal,
  }));
}

/**
 * Prisma answers P2025 when a conditional update or delete matches no row:
 * here, the status changed (e.g. a submit) after we read it. That is a 409.
 */
function statusChangedToConflict(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  ) {
    throw new ConflictException(
      'The quotation changed status meanwhile; only DRAFT or REJECTED can be changed',
    );
  }
  throw error;
}

/** Only rows the owner may still change; used as an extra guard in the write itself. */
const changeable = { status: { in: [...OWNER_CHANGEABLE_STATUSES] } };

/**
 * Which quotations a list call may return. Ownership is decided first and
 * `status` and `search` only add conditions on other keys, so a filter can
 * narrow the result but never widen it past what the user may see.
 */
export function buildListWhere(
  user: AuthUser,
  query: Pick<DocListQueryDto, 'status' | 'search'>,
): Prisma.QuotationWhereInput {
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
export class QuotationService {
  private readonly logger = new Logger(QuotationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  /** After commit: tells the owner and admins that this quotation changed (D18). */
  private broadcastChange(
    ownerId: string,
    id: string,
    status: RealtimeStatus,
  ): void {
    runAfterCommit(
      () =>
        this.realtime.broadcast(ownerId, { docType: 'QUOTATION', id, status }),
      this.logger,
      `realtime quotation ${id} ${status}`,
    );
  }

  /**
   * Creates a DRAFT quotation. Everything that can be rejected is checked first
   * and the transaction starts last, so the counter row lock inside
   * `nextNumber` is held for as short a time as possible. `now` is for tests.
   */
  async create(
    user: AuthUser,
    dto: CreateQuotationDto,
    now: Date = new Date(),
  ): Promise<QuotationResponse> {
    const issueDate = dto.issueDate ?? bangkokToday(now);
    assertValidUntil(issueDate, dto.validUntil);
    const totals = totalsOf(dto);

    const row = await this.prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, 'QUOTATION', now);
      const quotation = await tx.quotation.create({
        data: {
          number,
          issueDate: toDateOnly(issueDate),
          ...contentData(dto, totals),
          createdById: user.id,
          items: { create: itemRows(dto, totals) },
        },
        include: quotationInclude,
      });
      await tx.activityLog.create({
        data: {
          actorId: user.id,
          action: 'CREATE',
          docType: 'QUOTATION',
          docId: quotation.id,
          details: { number },
        },
      });
      return quotation;
    });
    this.broadcastChange(row.createdById, row.id, row.status);
    return toQuotation(row);
  }

  /** GET /quotation: a User gets their own quotations, an Admin gets all of them. */
  async list(
    user: AuthUser,
    query: DocListQueryDto,
  ): Promise<Paged<QuotationListItemResponse>> {
    const params = pageParams(query);
    const where = buildListWhere(user, query);
    const [rows, total] = await Promise.all([
      this.prisma.quotation.findMany({
        where,
        include: quotationListInclude,
        // id breaks ties so a page never repeats or skips a row.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: params.skip,
        take: params.take,
      }),
      this.prisma.quotation.count({ where }),
    ]);
    return paged(rows.map(toQuotationListItem), total, params);
  }

  /** GET /quotation/:id: 404 if it does not exist, 403 if it is not yours (Admin sees all). */
  async get(user: AuthUser, id: string): Promise<QuotationResponse> {
    const row = await this.prisma.quotation.findUnique({
      where: { id },
      include: quotationInclude,
    });
    if (!row) throw new NotFoundException('Quotation not found');
    if (user.role !== 'ADMIN' && row.createdById !== user.id) {
      throw new ForbiddenException('This quotation belongs to another user');
    }
    return toQuotation(row);
  }

  /**
   * PUT /quotation/:id: full update, items included (all lines replaced,
   * totals recalculated). Owner only, DRAFT or REJECTED only; the status and
   * reject reason are kept. A missing issueDate keeps the stored one.
   */
  async update(
    user: AuthUser,
    id: string,
    dto: UpdateQuotationDto,
  ): Promise<QuotationResponse> {
    // With an issueDate in the body the date check needs no database read.
    if (dto.issueDate) assertValidUntil(dto.issueDate, dto.validUntil);
    const totals = totalsOf(dto);

    const row = await this.prisma
      .$transaction(async (tx) => {
        const current = await this.findForChange(tx, user, id);
        const issueDate = dto.issueDate ?? formatDateOnly(current.issueDate);
        assertValidUntil(issueDate, dto.validUntil);

        const quotation = await tx.quotation.update({
          where: { id, ...changeable },
          data: {
            issueDate: toDateOnly(issueDate),
            ...contentData(dto, totals),
            items: { deleteMany: {}, create: itemRows(dto, totals) },
          },
          include: quotationInclude,
        });
        await tx.activityLog.create({
          data: {
            actorId: user.id,
            action: 'UPDATE',
            docType: 'QUOTATION',
            docId: id,
            details: { number: current.number },
          },
        });
        return quotation;
      })
      .catch(statusChangedToConflict);
    this.broadcastChange(row.createdById, row.id, row.status);
    return toQuotation(row);
  }

  /** DELETE /quotation/:id: owner only, DRAFT or REJECTED only. Lines go with it (cascade). */
  async remove(user: AuthUser, id: string): Promise<void> {
    const ownerId = await this.prisma
      .$transaction(async (tx) => {
        const current = await this.findForChange(tx, user, id);
        await tx.quotation.delete({ where: { id, ...changeable } });
        await tx.activityLog.create({
          data: {
            actorId: user.id,
            action: 'DELETE',
            docType: 'QUOTATION',
            docId: id,
            details: { number: current.number },
          },
        });
        return current.createdById;
      })
      .catch(statusChangedToConflict);
    this.broadcastChange(ownerId, id, 'DELETED');
  }

  /** PUT /quotation/:id/submit: owner only (admins included), DRAFT or REJECTED -> SUBMITTED. */
  submit(
    user: AuthUser,
    id: string,
    now: Date = new Date(),
  ): Promise<QuotationResponse> {
    return this.transition(user, id, 'SUBMIT', now);
  }

  /** PUT /quotation/:id/approve: Admin (guarded in the controller), SUBMITTED -> APPROVED. Own documents too (D8). */
  approve(
    user: AuthUser,
    id: string,
    now: Date = new Date(),
  ): Promise<QuotationResponse> {
    return this.transition(user, id, 'APPROVE', now);
  }

  /** PUT /quotation/:id/reject: Admin (guarded in the controller), SUBMITTED -> REJECTED with a reason. */
  reject(
    user: AuthUser,
    id: string,
    reason: string,
    now: Date = new Date(),
  ): Promise<QuotationResponse> {
    return this.transition(user, id, 'REJECT', now, reason);
  }

  /**
   * One transaction: read (404, 403 for submit, 409), conditional status
   * update (409 if someone else moved it first), activity log, in-app
   * notifications, then the fresh detail. LINE and email start after commit.
   */
  private async transition(
    user: AuthUser,
    id: string,
    action: ApprovalAction,
    now: Date,
    reason?: string,
  ): Promise<QuotationResponse> {
    const { row, after } = await this.prisma.$transaction(async (tx) => {
      const current = await tx.quotation.findUnique({
        where: { id },
        select: { number: true, status: true, createdById: true },
      });
      if (!current) throw new NotFoundException('Quotation not found');
      if (action === 'SUBMIT' && current.createdById !== user.id) {
        throw new ForbiddenException(
          'Only the owner can submit this quotation',
        );
      }
      assertTransition(action, current.status);

      const to = TRANSITIONS[action].to;
      const data = transitionData(action, user.id, now, reason);
      // D29: an approved document keeps the template it was approved with.
      if (action === 'APPROVE')
        data.templateSnapshot = await readTemplateSnapshot(tx);
      await conditionalTransition(tx.quotation, id, action, data);
      await tx.activityLog.create({
        data: {
          actorId: user.id,
          action,
          docType: 'QUOTATION',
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
        docType: 'QUOTATION',
        docId: id,
        docNumber: current.number,
        actorId: user.id,
        ownerId: current.createdById,
        ...(reason !== undefined ? { reason } : {}),
      });
      const row = await tx.quotation.findUniqueOrThrow({
        where: { id },
        include: quotationInclude,
      });
      return { row, after };
    });
    runAfterCommit(after, this.logger, `${action} quotation ${row.number}`);
    this.broadcastChange(row.createdById, row.id, row.status);
    return toQuotation(row);
  }

  /** 404 if missing, then the shared owner and status rules (403, 409). */
  private async findForChange(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    id: string,
  ) {
    const current = await tx.quotation.findUnique({
      where: { id },
      select: {
        number: true,
        status: true,
        createdById: true,
        issueDate: true,
      },
    });
    if (!current) throw new NotFoundException('Quotation not found');
    assertOwnerCanChange(current, user);
    return current;
  }
}
