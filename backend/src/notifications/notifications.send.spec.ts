import { Logger } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { sendEmail } from './email.js';
import { sendLine } from './line.js';
import { NotificationsService } from './notifications.service.js';
import type { NotifyEvent } from './notifications.types.js';

vi.mock('./email.js', async (original) => ({
  ...(await original<typeof import('./email.js')>()),
  sendEmail: vi.fn(async () => undefined),
}));
vi.mock('./line.js', () => ({ sendLine: vi.fn(async () => undefined) }));

const event = (patch: Partial<NotifyEvent> = {}): NotifyEvent => ({
  action: 'APPROVED',
  docType: 'INVOICE',
  docId: 'doc-1',
  docNumber: 'INV-20261212-0001',
  actorId: 'admin-1',
  ownerId: 'owner-1',
  ...patch,
});

function setup(contact: { email: string; lineUserId: string | null } | null) {
  const summary = vi.fn(async (_args: unknown) => ({
    customerName: 'ABC',
    total: new Prisma.Decimal('1070'),
    amount: new Prisma.Decimal('500'),
  }));
  const tx = {
    user: {
      findMany: vi.fn(async () =>
        contact ? [{ id: 'owner-1', ...contact }] : [],
      ),
    },
    notification: { createMany: vi.fn(async () => ({ count: 1 })) },
    quotation: { findUniqueOrThrow: summary },
    invoice: { findUniqueOrThrow: summary },
    receipt: { findUniqueOrThrow: summary },
  };
  const service = new NotificationsService();
  const notify = (e = event()) =>
    service.notify(tx as unknown as Prisma.TransactionClient, e);
  return { tx, summary, notify };
}

describe('NotificationsService sends', () => {
  let error: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('SMTP_HOST', 'smtp.test');
    vi.stubEnv('SMTP_USER', 'from@test.local');
    vi.stubEnv('SMTP_PASS', 'secret');
    error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('sends nothing until the after-commit function runs', async () => {
    const { notify } = setup({ email: 'o@test.local', lineUserId: 'U1' });
    const after = await notify();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(sendLine).not.toHaveBeenCalled();

    await after();
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'smtp.test', port: 465 }),
      ['o@test.local'],
      expect.objectContaining({ subject: 'INV-20261212-0001 was approved' }),
    );
    expect(sendLine).toHaveBeenCalledWith(
      ['U1'],
      'INV-20261212-0001 was approved',
    );
  });

  it('reads the receipt amount for a receipt', async () => {
    const { notify } = setup({ email: 'o@test.local', lineUserId: null });
    await (
      await notify(event({ docType: 'RECEIPT' }))
    )();
    expect(vi.mocked(sendEmail).mock.calls[0][2].text).toContain(
      'Amount: THB 500.00',
    );
    expect(sendLine).not.toHaveBeenCalled();
  });

  it('without SMTP: no document read, no email, LINE still sent', async () => {
    vi.stubEnv('SMTP_PASS', '');
    const { notify, summary } = setup({
      email: 'o@test.local',
      lineUserId: 'U1',
    });
    await (
      await notify()
    )();
    expect(summary).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(sendLine).toHaveBeenCalled();
  });

  it('a deactivated owner gets the in-app row but no send', async () => {
    const { tx, notify } = setup(null);
    await (
      await notify()
    )();
    expect(tx.notification.createMany).toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(sendLine).not.toHaveBeenCalled();
  });

  it('a failed email is logged, does not throw and does not stop LINE', async () => {
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error('bad password'));
    const { notify } = setup({ email: 'o@test.local', lineUserId: 'U1' });
    await expect((await notify())()).resolves.toBeUndefined();
    expect(sendLine).toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('email notification failed'),
    );
  });

  it('gives up on a hanging send after 5 s', async () => {
    vi.useFakeTimers();
    vi.mocked(sendEmail).mockReturnValueOnce(new Promise(() => {}));
    const { notify } = setup({ email: 'o@test.local', lineUserId: null });
    const done = (await notify())();
    await vi.advanceTimersByTimeAsync(5000);
    await expect(done).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('timed out after 5000 ms'),
    );
  });
});
