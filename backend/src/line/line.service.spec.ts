import { replyLine } from '../notifications/line.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { LINK_CODE_TTL_MS, LineService, newLinkCode } from './line.service.js';

vi.mock('../notifications/line.js', () => ({
  replyLine: vi.fn(async () => undefined),
}));

const NOW = new Date('2026-12-12T03:00:00.000Z');
const USER_ID = '11111111-1111-4111-8111-111111111111';

type Row = {
  id: string;
  lineLinkCode: string | null;
  lineLinkExpiresAt: Date | null;
};

/** Applies findFirst's code + expiry filter to one stored user. */
function setup(row: Row) {
  const prisma = {
    user: {
      findFirst: vi.fn(
        async (args: {
          where: {
            lineLinkCode: string;
            lineLinkExpiresAt: { gt: Date };
            NOT?: { id: string };
          };
        }) => {
          const w = args.where;
          const match =
            row.lineLinkCode === w.lineLinkCode &&
            !!row.lineLinkExpiresAt &&
            row.lineLinkExpiresAt > w.lineLinkExpiresAt.gt &&
            row.id !== w.NOT?.id;
          return match ? { id: row.id } : null;
        },
      ),
      update: vi.fn(async () => ({})),
    },
  };
  return {
    prisma,
    service: new LineService(prisma as unknown as PrismaService),
  };
}

const textEvent = (text: string) => ({
  type: 'message',
  replyToken: 'r1',
  source: { userId: 'U-line' },
  message: { type: 'text', text },
});

beforeEach(() => vi.mocked(replyLine).mockClear());
afterEach(() => vi.unstubAllEnvs());

describe('newLinkCode', () => {
  it('is 6 characters with no look-alikes', () => {
    for (let i = 0; i < 200; i++)
      expect(newLinkCode()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  });
});

describe('createLinkCode', () => {
  it('saves the code with a 10-minute expiry and returns the add-friend link', async () => {
    vi.stubEnv('LINE_ADD_FRIEND_URL', 'https://lin.ee/abc');
    const { prisma, service } = setup({
      id: 'other',
      lineLinkCode: null,
      lineLinkExpiresAt: null,
    });
    const res = await service.createLinkCode(USER_ID, NOW);
    const expiresAt = new Date(NOW.getTime() + LINK_CODE_TTL_MS);
    expect(res).toEqual({
      code: expect.stringMatching(/^[A-Z2-9]{6}$/),
      expiresAt: expiresAt.toISOString(),
      addFriendUrl: 'https://lin.ee/abc',
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: USER_ID },
      data: { lineLinkCode: res.code, lineLinkExpiresAt: expiresAt },
    });
  });
});

describe('handleWebhook', () => {
  it('links the sender of an unexpired code, clears it and replies "Linked"', async () => {
    const { prisma, service } = setup({
      id: USER_ID,
      lineLinkCode: 'K7Q2MX',
      lineLinkExpiresAt: new Date(NOW.getTime() + 60_000),
    });
    await service.handleWebhook({ events: [textEvent(' k7q2mx ')] }, NOW);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: USER_ID },
      data: {
        lineUserId: 'U-line',
        lineLinkCode: null,
        lineLinkExpiresAt: null,
      },
    });
    expect(replyLine).toHaveBeenCalledWith('r1', 'Linked');
  });

  it('ignores an expired code', async () => {
    const { prisma, service } = setup({
      id: USER_ID,
      lineLinkCode: 'K7Q2MX',
      lineLinkExpiresAt: new Date(NOW.getTime() - 1),
    });
    await service.handleWebhook({ events: [textEvent('K7Q2MX')] }, NOW);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(replyLine).not.toHaveBeenCalled();
  });

  it('ignores other text, other events and a missing body', async () => {
    const { prisma, service } = setup({
      id: USER_ID,
      lineLinkCode: 'K7Q2MX',
      lineLinkExpiresAt: new Date(NOW.getTime() + 60_000),
    });
    await service.handleWebhook(
      {
        events: [
          textEvent('hello there'),
          { type: 'follow', source: { userId: 'U' } },
        ],
      },
      NOW,
    );
    await service.handleWebhook({}, NOW);
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  // Found in the spec section 8 review (PR #52): the webhook body is a type, not a DTO, so the
  // ValidationPipe does not check it. A body signed by LINE but of an odd shape used to give 500.
  it('ignores a body of an unexpected shape instead of throwing', async () => {
    const { prisma, service } = setup({
      id: USER_ID,
      lineLinkCode: 'K7Q2MX',
      lineLinkExpiresAt: new Date(NOW.getTime() + 60_000),
    });
    const odd: unknown[] = [
      null,
      'text',
      [],
      { events: null },
      { events: 'K7Q2MX' },
      { events: { 0: textEvent('K7Q2MX') } },
      { events: [null, 1, 'x', []] },
      {
        events: [
          { ...textEvent('K7Q2MX'), message: { type: 'text', text: 123 } },
        ],
      },
      { events: [{ ...textEvent('K7Q2MX'), message: 'K7Q2MX' }] },
      { events: [{ ...textEvent('K7Q2MX'), source: { userId: 42 } }] },
      { events: [{ ...textEvent('K7Q2MX'), source: 'U-line' }] },
    ];
    for (const body of odd) {
      await expect(
        service.handleWebhook(body as never, NOW),
      ).resolves.toBeUndefined();
    }
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('still links when the reply token is not a string, without replying', async () => {
    const { prisma, service } = setup({
      id: USER_ID,
      lineLinkCode: 'K7Q2MX',
      lineLinkExpiresAt: new Date(NOW.getTime() + 60_000),
    });
    await service.handleWebhook(
      { events: [{ ...textEvent('K7Q2MX'), replyToken: 7 }] } as never,
      NOW,
    );
    expect(prisma.user.update).toHaveBeenCalled();
    expect(replyLine).not.toHaveBeenCalled();
  });

  it('does not throw when the reply fails', async () => {
    vi.mocked(replyLine).mockRejectedValueOnce(
      new Error('LINE reply failed: 400'),
    );
    const { service } = setup({
      id: USER_ID,
      lineLinkCode: 'K7Q2MX',
      lineLinkExpiresAt: new Date(NOW.getTime() + 60_000),
    });
    await expect(
      service.handleWebhook({ events: [textEvent('K7Q2MX')] }, NOW),
    ).resolves.toBeUndefined();
  });
});

describe('unlink', () => {
  it('clears the LINE user id', async () => {
    const { prisma, service } = setup({
      id: USER_ID,
      lineLinkCode: null,
      lineLinkExpiresAt: null,
    });
    await service.unlink(USER_ID);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: USER_ID },
      data: { lineUserId: null, lineLinkCode: null, lineLinkExpiresAt: null },
    });
  });
});
