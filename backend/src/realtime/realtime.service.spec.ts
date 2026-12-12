import { ServiceUnavailableException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '../auth/index.js';
import {
  BROADCAST_TIMEOUT_MS,
  REALTIME_TOKEN_TTL_SECONDS,
  RealtimeService,
} from './realtime.service.js';
import type { RealtimeChange } from './realtime.types.js';

const SECRET = 'test-supabase-jwt-secret-of-reasonable-length';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const user: AuthUser = { id: USER_ID, role: 'USER' };
const admin: AuthUser = { id: USER_ID, role: 'ADMIN' };
const NOW = new Date('2026-12-12T03:00:00.000Z');
const change: RealtimeChange = {
  docType: 'INVOICE',
  id: '11111111-1111-4111-8111-111111111111',
  status: 'SUBMITTED',
};

const jwt = new JwtService({});
const service = () => new RealtimeService(jwt);

beforeEach(() => {
  vi.stubEnv('SUPABASE_JWT_SECRET', SECRET);
  vi.stubEnv('SUPABASE_URL', 'https://ref.supabase.co/');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_test');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('RealtimeService.issueToken', () => {
  it('signs HS256 with SUPABASE_JWT_SECRET and the claims RLS reads', async () => {
    const { token } = await service().issueToken(user, NOW);
    const header = JSON.parse(
      Buffer.from(token.split('.')[0], 'base64url').toString(),
    ) as { alg: string };
    expect(header.alg).toBe('HS256');
    const iat = NOW.getTime() / 1000;
    // verify throws on a wrong secret or algorithm; the clock is set to NOW.
    const claims = jwt.verify<Record<string, unknown>>(token, {
      secret: SECRET,
      algorithms: ['HS256'],
      audience: 'authenticated',
      clockTimestamp: iat,
    });
    expect(claims).toEqual({
      sub: USER_ID,
      role: 'authenticated',
      aud: 'authenticated',
      app_role: 'USER',
      iat,
      exp: iat + 3600,
    });
  });

  it('puts ADMIN in app_role for an admin', async () => {
    const { token } = await service().issueToken(admin, NOW);
    expect(jwt.decode<{ app_role: string }>(token).app_role).toBe('ADMIN');
  });

  it('expires after 1 hour, and expiresAt says when', async () => {
    const { token, expiresAt } = await service().issueToken(user, NOW);
    expect(REALTIME_TOKEN_TTL_SECONDS).toBe(3600);
    expect(expiresAt).toBe('2026-12-12T04:00:00.000Z');
    const exp = NOW.getTime() / 1000 + 3600;
    expect(() =>
      jwt.verify(token, { secret: SECRET, clockTimestamp: exp - 1 }),
    ).not.toThrow();
    expect(() =>
      jwt.verify(token, { secret: SECRET, clockTimestamp: exp + 1 }),
    ).toThrow(/expired/);
  });

  it('answers 503 when SUPABASE_JWT_SECRET is not set', async () => {
    vi.stubEnv('SUPABASE_JWT_SECRET', '');
    await expect(service().issueToken(user, NOW)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});

describe('RealtimeService.broadcast', () => {
  const okFetch = () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(null, { status: 202 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('sends one private "changed" message to user:<owner> and to admins', async () => {
    const fetchMock = okFetch();
    await service().broadcast(USER_ID, change);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://ref.supabase.co/realtime/v1/api/broadcast');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      apikey: 'sb_secret_test',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init.body as string)).toEqual({
      messages: [
        {
          topic: `user:${USER_ID}`,
          event: 'changed',
          payload: change,
          private: true,
        },
        { topic: 'admins', event: 'changed', payload: change, private: true },
      ],
    });
  });

  it('adds a Bearer header for a legacy service_role key', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'eyJlegacy');
    const fetchMock = okFetch();
    await service().broadcast(USER_ID, change);
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      apikey: 'eyJlegacy',
      Authorization: 'Bearer eyJlegacy',
    });
  });

  it('times out after 5 s', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    okFetch();
    await service().broadcast(USER_ID, change);
    expect(BROADCAST_TIMEOUT_MS).toBe(5000);
    expect(timeout).toHaveBeenCalledWith(5000);
  });

  it('logs and does not throw when the request fails or times out', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('The operation timed out.', 'TimeoutError');
      }),
    );
    const s = service();
    const log = vi
      .spyOn(
        (s as unknown as { logger: { error: () => void } }).logger,
        'error',
      )
      .mockImplementation(() => {});
    await expect(s.broadcast(USER_ID, change)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('timed out'));
  });

  it('logs and does not throw on a non-2xx answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('bad key', { status: 401 })),
    );
    const s = service();
    const log = vi
      .spyOn(
        (s as unknown as { logger: { error: () => void } }).logger,
        'error',
      )
      .mockImplementation(() => {});
    await expect(s.broadcast(USER_ID, change)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('401'));
  });

  it('skips without fetching or throwing when Supabase is not configured', async () => {
    vi.stubEnv('SUPABASE_URL', '');
    const fetchMock = okFetch();
    const s = service();
    vi.spyOn(
      (s as unknown as { logger: { warn: () => void } }).logger,
      'warn',
    ).mockImplementation(() => {});
    await expect(s.broadcast(USER_ID, change)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
