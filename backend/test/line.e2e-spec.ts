import { createHmac } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const SECRET = 'test-secret';
const CHANNEL_SECRET = 'line-channel-secret';
const USER_ID = '11111111-1111-4111-8111-111111111111';

const sign = (raw: string) =>
  createHmac('sha256', CHANNEL_SECRET).update(raw).digest('base64');

describe('LINE (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: {
    user: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  const auth = async () =>
    `Bearer ${await new JwtService({}).signAsync(
      { sub: USER_ID, role: 'USER' },
      { secret: SECRET, expiresIn: 300 },
    )}`;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    vi.stubEnv('LINE_CHANNEL_SECRET', CHANNEL_SECRET);
    vi.stubEnv('LINE_ADD_FRIEND_URL', 'https://lin.ee/abc');
    prisma = {
      user: {
        findFirst: vi.fn(async () => null),
        update: vi.fn(async () => ({})),
      },
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    // Same options as main.ts.
    app = moduleRef.createNestApplication({ rawBody: true });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await app.close();
  });

  it('webhook: 200 without login for a valid signature over the raw body', async () => {
    // Odd spacing on purpose: the signature must be checked on the bytes LINE sent.
    const raw = '{ "destination":"U0",  "events": [ {"type":"follow"} ] }';
    await request(app.getHttpServer())
      .post('/line/webhook')
      .set('Content-Type', 'application/json')
      .set('x-line-signature', sign(raw))
      .send(raw)
      .expect(200);
  });

  // Found in the spec section 8 review (PR #52): the webhook body is a type, not a DTO, so the
  // ValidationPipe does not check it. A body signed by LINE but of an odd shape used to give 500.
  it('webhook: 200 for a signed body of an unexpected shape', async () => {
    // Not 'null': Express's JSON parser (strict) answers 400 to a non-object body before
    // the controller runs. LINE always sends an object; the unit test covers null.
    for (const raw of [
      '{"events":"K7Q2MX"}',
      '{"events":{"a":1}}',
      '{"events":[{"type":"message","source":{"userId":"U1"},"message":{"type":"text","text":123}}]}',
    ]) {
      await request(app.getHttpServer())
        .post('/line/webhook')
        .set('Content-Type', 'application/json')
        .set('x-line-signature', sign(raw))
        .send(raw)
        .expect(200);
    }
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('webhook: 401 for a bad or missing signature', async () => {
    const raw = '{"events":[]}';
    await request(app.getHttpServer())
      .post('/line/webhook')
      .set('Content-Type', 'application/json')
      .set('x-line-signature', sign('{"events":[1]}'))
      .send(raw)
      .expect(401);
    await request(app.getHttpServer())
      .post('/line/webhook')
      .set('Content-Type', 'application/json')
      .send(raw)
      .expect(401);
  });

  it('link-code: login required, 201 with code, expiry and link', async () => {
    await request(app.getHttpServer()).post('/line/link-code').expect(401);
    const res = await request(app.getHttpServer())
      .post('/line/link-code')
      .set('Authorization', await auth())
      .expect(201);
    expect(res.body).toEqual({
      code: expect.stringMatching(/^[A-Z2-9]{6}$/),
      expiresAt: expect.any(String),
      addFriendUrl: 'https://lin.ee/abc',
    });
  });

  it('DELETE /line/link: 204 and clears the LINE user id', async () => {
    await request(app.getHttpServer())
      .delete('/line/link')
      .set('Authorization', await auth())
      .expect(204);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: USER_ID } }),
    );
  });
});
