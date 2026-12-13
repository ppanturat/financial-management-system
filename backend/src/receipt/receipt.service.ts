import {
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
  conditionalTransition,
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
  type Paged,
} from '../common/index.js';
import { Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { readTemplateSnapshot } from '../settings/template-config.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { RealtimeStatus } from '../realtime/realtime.types.js';
import type { CreateReceiptDto } from './dto/create-receipt.dto.js';
import type { ReceiptListQueryDto } from './dto/receipt-list-query.dto.js';
import type {
  ReceiptListItemResponse,
  ReceiptResponse,
} from './dto/receipt-response.dto.js';
import type { UpdateReceiptDto } from './dto/update-receipt.dto.js';
import {
  receiptInclude,
  toReceipt,
  toReceiptListItem,
} from './receipt.mapper.js';

/** Optional text fields: nothing, null and "" all mean "no value" and are stored as null. */
const orNull = (value?: string | null): string | null => value || null;

/** The columns a create or an update writes from the body (receiptDate is handled apart). */
function contentData(dto: UpdateReceiptDto) {
  return {
    paymentDate: toDateOnly(dto.paymentDate),
    amount: new Prisma.Decimal(dto.amount),
    paymentMethod: dto.paymentMethod,
    transactionRef: orNull(dto.transactionRef),
    receivedBy: orNull(dto.receivedBy),
  };
}

/**
 * Which receipts a list call may return. Ownership is decided first and the
 * filters only add conditions on other keys, so `?invoiceId=` of someone
 * else's invoice gives an empty list to a User, never their receipts.
 */
export function buildReceiptListWhere(
  user: AuthUser,
  query: Pick<ReceiptListQueryDto, 'status' | 'search' | 'invoiceId'>,
): Prisma.ReceiptWhereInput {
  const search = query.search?.trim();
  return {
    ...(user.role === 'ADMIN' ? {} : { createdById: user.id }),
    ...(query.status ? { status: query.status } : {}),
    ...(query.invoiceId ? { invoiceId: query.invoiceId } : {}),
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

/** Locks the invoice row (SELECT ... FOR UPDATE) until the transaction ends (D15). */
export async function lockInvoice(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  invoiceId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${invoiceId}::uuid FOR UPDATE`;
}

/**
 * The D9 cap with the D15 lock: the amounts of an invoice's receipts that are
 * not REJECTED (DRAFT, SUBMITTED and APPROVED all count) may not add up to
 * more than the invoice total. Locks the invoice row first, so two requests
 * for the same invoice take turns and the second one sees the first one's
 * receipt. Call it inside the transaction that saves the receipt.
 * `excludeReceiptId` leaves out the receipt being edited or resubmitted.
 */
export async function assertWithinInvoiceTotal(
  tx: Pick<Prisma.TransactionClient, '$queryRaw' | 'receipt'>,
  invoice: { id: string; total: Prisma.Decimal },
  newAmount: Prisma.Decimal,
  excludeReceiptId?: string,
): Promise<void> {
  await lockInvoice(tx, invoice.id);
  const { _sum } = await tx.receipt.aggregate({
    where: {
      invoiceId: invoice.id,
      status: { not: 'REJECTED' },
      ...(excludeReceiptId ? { id: { not: excludeReceiptId } } : {}),
    },
    _sum: { amount: true },
  });
  const received = _sum.amount ?? new Prisma.Decimal(0);
  if (received.plus(newAmount).gt(invoice.total)) {
    const left = Prisma.Decimal.max(invoice.total.minus(received), 0);
    throw new ConflictException(
      `Only ${left.toFixed(2)} of the invoice total is left to receive (${received.toFixed(2)} is already on receipts that are not rejected), but this receipt is ${newAmount.toFixed(2)}`,
    );
  }
}

@Injectable()
export class ReceiptService {
  private readonly logger = new Logger(ReceiptService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  /** After commit: tells the owner and admins that this receipt changed (D18). */
  private broadcastChange(
    ownerId: string,
    id: string,
    status: RealtimeStatus,
  ): void {
    runAfterCommit(
      () =>
        this.realtime.broadcast(ownerId, { docType: 'RECEIPT', id, status }),
      this.logger,
      `realtime receipt ${id} ${status}`,
    );
  }

  /**
   * POST /receipt (D9, D15). Checks in this order: 404 (no such invoice), 403
   * (not yours, unless Admin), 409 (invoice not APPROVED). Then one
   * transaction: lock the invoice and check the cap (409), number, insert,
   * log. The invoice is read before the transaction because an APPROVED
   * invoice is locked and its total and customer cannot change. The receipt
   * belongs to the invoice's owner (HANDOFF decision 3, confirmed by B for
   * receipts), so an Admin recording a payment does not take it over and
   * cannot approve their own receipt; the log names the caller.
   */
  async create(
    user: AuthUser,
    dto: CreateReceiptDto,
    now: Date = new Date(),
  ): Promise<ReceiptResponse> {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: dto.invoiceId },
      select: {
        id: true,
        number: true,
        status: true,
        total: true,
        createdById: true,
        customerName: true,
        customerAddress: true,
        customerContact: true,
        customerTaxId: true,
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (user.role !== 'ADMIN' && invoice.createdById !== user.id) {
      throw new ForbiddenException('This invoice belongs to another user');
    }
    if (invoice.status !== 'APPROVED') {
      throw new ConflictException(
        `Only an APPROVED invoice can get a receipt; this one is ${invoice.status}`,
      );
    }
    const content = contentData(dto);
    const receiptDate = dto.receiptDate ?? bangkokToday(now);

    const row = await this.prisma.$transaction(async (tx) => {
      await assertWithinInvoiceTotal(tx, invoice, content.amount);
      const number = await nextNumber(tx, 'RECEIPT', now);
      const receipt = await tx.receipt.create({
        data: {
          number,
          invoiceId: invoice.id,
          receiptDate: toDateOnly(receiptDate),
          ...content,
          customerName: invoice.customerName,
          customerAddress: invoice.customerAddress,
          customerContact: invoice.customerContact,
          customerTaxId: invoice.customerTaxId,
          createdById: invoice.createdById,
        },
        include: receiptInclude,
      });
      await tx.activityLog.create({
        data: {
          actorId: user.id,
          action: 'CREATE',
          docType: 'RECEIPT',
          docId: receipt.id,
          details: {
            number,
            invoiceId: invoice.id,
            invoiceNumber: invoice.number,
            amount: content.amount.toFixed(2),
          },
        },
      });
      return receipt;
    });
    this.broadcastChange(row.createdById, row.id, row.status);
    return toReceipt(row);
  }

  /** GET /receipt: a User gets their own receipts, an Admin gets all of them; `?invoiceId=` narrows to one invoice. */
  async list(
    user: AuthUser,
    query: ReceiptListQueryDto,
  ): Promise<Paged<ReceiptListItemResponse>> {
    const params = pageParams(query);
    const where = buildReceiptListWhere(user, query);
    const [rows, total] = await Promise.all([
      this.prisma.receipt.findMany({
        where,
        include: receiptInclude,
        // id breaks ties so a page never repeats or skips a row.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: params.skip,
        take: params.take,
      }),
      this.prisma.receipt.count({ where }),
    ]);
    return paged(rows.map(toReceiptListItem), total, params);
  }

  /** GET /receipt/:id: 404 if it does not exist, 403 if it is not yours (Admin sees all). */
  async get(user: AuthUser, id: string): Promise<ReceiptResponse> {
    const row = await this.prisma.receipt.findUnique({
      where: { id },
      include: receiptInclude,
    });
    if (!row) throw new NotFoundException('Receipt not found');
    if (user.role !== 'ADMIN' && row.createdById !== user.id) {
      throw new ForbiddenException('This receipt belongs to another user');
    }
    return toReceipt(row);
  }

  /**
   * PUT /receipt/:id: full update of the payment fields. Owner only (admins
   * included), DRAFT or REJECTED only; the invoice, the customer, the status
   * and the reject reason are kept, and a missing receiptDate keeps the
   * stored one. The new amount must still fit (D15), so the lock and the
   * re-sum run on every save. On a REJECTED receipt that is an early "would
   * it fit?" answer; resubmit checks again.
   */
  async update(
    user: AuthUser,
    id: string,
    dto: UpdateReceiptDto,
  ): Promise<ReceiptResponse> {
    const content = contentData(dto);
    const row = await this.prisma
      .$transaction(async (tx) => {
        const current = await this.findForChange(tx, user, id);
        await assertWithinInvoiceTotal(tx, current.invoice, content.amount, id);
        const receipt = await tx.receipt.update({
          where: { id, ...ownerChangeableWhere },
          data: {
            ...(dto.receiptDate
              ? { receiptDate: toDateOnly(dto.receiptDate) }
              : {}),
            ...content,
          },
          include: receiptInclude,
        });
        await tx.activityLog.create({
          data: {
            actorId: user.id,
            action: 'UPDATE',
            docType: 'RECEIPT',
            docId: id,
            details: {
              number: current.number,
              amount: content.amount.toFixed(2),
            },
          },
        });
        return receipt;
      })
      .catch(statusChangedToConflict('receipt'));
    this.broadcastChange(row.createdById, row.id, row.status);
    return toReceipt(row);
  }

  /** DELETE /receipt/:id: owner only (admins included), DRAFT or REJECTED only. */
  async remove(user: AuthUser, id: string): Promise<void> {
    const ownerId = await this.prisma
      .$transaction(async (tx) => {
        const current = await this.findForChange(tx, user, id);
        await tx.receipt.delete({ where: { id, ...ownerChangeableWhere } });
        await tx.activityLog.create({
          data: {
            actorId: user.id,
            action: 'DELETE',
            docType: 'RECEIPT',
            docId: id,
            details: { number: current.number },
          },
        });
        return current.createdById;
      })
      .catch(statusChangedToConflict('receipt'));
    this.broadcastChange(ownerId, id, 'DELETED');
  }

  /** PUT /receipt/:id/submit: owner only (admins included), DRAFT or REJECTED -> SUBMITTED. */
  submit(
    user: AuthUser,
    id: string,
    now: Date = new Date(),
  ): Promise<ReceiptResponse> {
    return this.transition(user, id, 'SUBMIT', now);
  }

  /** PUT /receipt/:id/approve: Admin (guarded in the controller), SUBMITTED -> APPROVED. */
  approve(
    user: AuthUser,
    id: string,
    now: Date = new Date(),
  ): Promise<ReceiptResponse> {
    return this.transition(user, id, 'APPROVE', now);
  }

  /** PUT /receipt/:id/reject: Admin (guarded in the controller), SUBMITTED -> REJECTED with a reason. */
  reject(
    user: AuthUser,
    id: string,
    reason: string,
    now: Date = new Date(),
  ): Promise<ReceiptResponse> {
    return this.transition(user, id, 'REJECT', now, reason);
  }

  /**
   * One transaction: read (404, 403 for submit, 409), the D15 cap on a
   * resubmit from REJECTED (409), conditional status update (409 if someone
   * else moved it first), activity log, in-app notifications, then the fresh
   * detail. LINE and email start after commit.
   *
   * Only a resubmit from REJECTED re-checks the cap: a REJECTED receipt is not
   * in the sum, so submitting it adds its amount back. A DRAFT already counts,
   * a SUBMITTED receipt cannot be edited and an APPROVED invoice cannot
   * change, so submit from DRAFT and approve add nothing.
   */
  private async transition(
    user: AuthUser,
    id: string,
    action: ApprovalAction,
    now: Date,
    reason?: string,
  ): Promise<ReceiptResponse> {
    const { row, after } = await this.prisma.$transaction(async (tx) => {
      const current = await tx.receipt.findUnique({
        where: { id },
        select: {
          number: true,
          status: true,
          createdById: true,
          invoice: { select: { id: true, total: true } },
        },
      });
      if (!current) throw new NotFoundException('Receipt not found');
      if (action === 'SUBMIT' && current.createdById !== user.id) {
        throw new ForbiddenException('Only the owner can submit this receipt');
      }
      assertTransition(action, current.status);

      if (action === 'SUBMIT' && current.status === 'REJECTED') {
        // Lock first, then read the amount: a PUT of this receipt takes the
        // same lock, so once we hold it the amount cannot change any more.
        await lockInvoice(tx, current.invoice.id);
        const { amount } = await tx.receipt.findUniqueOrThrow({
          where: { id },
          select: { amount: true },
        });
        await assertWithinInvoiceTotal(tx, current.invoice, amount, id);
      }

      const to = TRANSITIONS[action].to;
      const data = transitionData(action, user.id, now, reason);
      // D29: an approved document keeps the template it was approved with.
      if (action === 'APPROVE')
        data.templateSnapshot = await readTemplateSnapshot(tx);
      await conditionalTransition(tx.receipt, id, action, data);
      await tx.activityLog.create({
        data: {
          actorId: user.id,
          action,
          docType: 'RECEIPT',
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
        docType: 'RECEIPT',
        docId: id,
        docNumber: current.number,
        actorId: user.id,
        ownerId: current.createdById,
        ...(reason !== undefined ? { reason } : {}),
      });
      const row = await tx.receipt.findUniqueOrThrow({
        where: { id },
        include: receiptInclude,
      });
      return { row, after };
    });
    runAfterCommit(after, this.logger, `${action} receipt ${row.number}`);
    this.broadcastChange(row.createdById, row.id, row.status);
    return toReceipt(row);
  }

  /**
   * 404 if missing, then the shared owner and status rules (403, 409). Also
   * reads the invoice's id and total for the cap; an APPROVED invoice cannot
   * change, so reading them before the lock is safe.
   */
  private async findForChange(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    id: string,
  ) {
    const current = await tx.receipt.findUnique({
      where: { id },
      select: {
        number: true,
        status: true,
        createdById: true,
        invoice: { select: { id: true, total: true } },
      },
    });
    if (!current) throw new NotFoundException('Receipt not found');
    assertOwnerCanChange(current, user);
    return current;
  }
}
