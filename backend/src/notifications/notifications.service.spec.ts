import type { Prisma } from '../generated/prisma/client.js';
import {
  notificationMessage,
  NotificationsService,
} from './notifications.service.js';
import type { NotifyEvent } from './notifications.types.js';

const event = (patch: Partial<NotifyEvent> = {}): NotifyEvent => ({
  action: 'SUBMITTED',
  docType: 'QUOTATION',
  docId: 'doc-1',
  docNumber: 'Q-20261211-0001',
  actorId: 'owner-1',
  ownerId: 'owner-1',
  ...patch,
});

function setup(adminIds: string[] = ['admin-1', 'admin-2']) {
  const tx = {
    user: {
      findMany: vi.fn(async (args: { where: { id?: string } }) =>
        (args.where.id ? [args.where.id] : adminIds).map((id) => ({
          id,
          email: `${id}@test.local`,
          lineUserId: null,
        })),
      ),
    },
    notification: { createMany: vi.fn(async () => ({ count: 0 })) },
  };
  const service = new NotificationsService();
  const notify = (e: NotifyEvent) =>
    service.notify(tx as unknown as Prisma.TransactionClient, e);
  const rows = () =>
    (tx.notification.createMany.mock.calls[0] as any)[0].data as Record<
      string,
      unknown
    >[];
  return { tx, notify, rows };
}

describe('NotificationsService.notify', () => {
  it('SUBMITTED writes one row per active admin', async () => {
    const { tx, notify, rows } = setup();
    await notify(event());

    expect(tx.user.findMany).toHaveBeenCalledWith({
      where: { role: 'ADMIN', isActive: true },
      select: { id: true, email: true, lineUserId: true },
    });
    expect(rows()).toEqual([
      {
        userId: 'admin-1',
        type: 'SUBMITTED',
        docType: 'QUOTATION',
        docId: 'doc-1',
        message: 'Q-20261211-0001 was submitted',
      },
      {
        userId: 'admin-2',
        type: 'SUBMITTED',
        docType: 'QUOTATION',
        docId: 'doc-1',
        message: 'Q-20261211-0001 was submitted',
      },
    ]);
  });

  it('SUBMITTED by an admin still notifies that admin', async () => {
    const { notify, rows } = setup(['admin-1']);
    await notify(event({ actorId: 'admin-1', ownerId: 'admin-1' }));
    expect(rows().map((r) => r.userId)).toEqual(['admin-1']);
  });

  it('SUBMITTED with no active admins writes nothing', async () => {
    const { tx, notify } = setup([]);
    await notify(event());
    expect(tx.notification.createMany).not.toHaveBeenCalled();
  });

  it.each(['APPROVED', 'REJECTED'] as const)(
    '%s writes one row for the owner only',
    async (action) => {
      const { tx, notify, rows } = setup();
      await notify(
        event({ action, docType: 'INVOICE', actorId: 'admin-1', reason: 'x' }),
      );

      expect(tx.user.findMany).toHaveBeenCalledWith({
        where: { id: 'owner-1', isActive: true },
        select: { id: true, email: true, lineUserId: true },
      });
      expect(rows()).toHaveLength(1);
      expect(rows()[0]).toMatchObject({
        userId: 'owner-1',
        type: action,
        docType: 'INVOICE',
        docId: 'doc-1',
      });
    },
  );

  it('returns an after-commit function that resolves', async () => {
    const { notify } = setup();
    const after = await notify(event());
    await expect(after()).resolves.toBeUndefined();
  });
});

describe('notificationMessage', () => {
  it('uses the document number and the action', () => {
    expect(notificationMessage(event({ action: 'APPROVED' }))).toBe(
      'Q-20261211-0001 was approved',
    );
  });

  it('adds the reason when rejected', () => {
    expect(
      notificationMessage(event({ action: 'REJECTED', reason: 'Wrong price' })),
    ).toBe('Q-20261211-0001 was rejected: Wrong price');
  });

  it('works without a reason when rejected', () => {
    expect(notificationMessage(event({ action: 'REJECTED' }))).toBe(
      'Q-20261211-0001 was rejected',
    );
  });
});
