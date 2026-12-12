import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const SECRET = 'test-secret';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const ID = '22222222-2222-4222-8222-222222222222';

const row = {
  id: ID,
  userId: USER_ID,
  type: 'APPROVED',
  docType: 'INVOICE',
  docId: '33333333-3333-4333-8333-333333333333',
  message: 'INV-20261212-0001 was approved',
  readAt: null,
  createdAt: new Date('2026-12-12T03:00:00.000Z'),
  updatedAt: new Date('2026-12-12T03:00:00.000Z'),
};

function createStubPrisma() {
  return {
    notification: {
      findMany: vi.fn(async (_args?: unknown) => [row]),
      count: vi.fn(async (_args?: unknown) => 1),
      findFirst: vi.fn(async (_args?: unknown) => row as typeof row | null),
      updateMany: vi.fn(async (_args?: unknown) => ({ count: 3 })),
    },
  };
}

describe('Notifications (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: ReturnType<typeof createStubPrisma>;
  const auth = async (role: 'USER' | 'ADMIN' = 'USER') =>
    `Bearer ${await new JwtService({}).signAsync(
      { sub: USER_ID, role },
      { secret: SECRET, expiresIn: 300 },
    )}`;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    prisma = createStubPrisma();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication();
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
    await app.close();
  });

  it('needs a login on every route (401)', async () => {
    const server = app.getHttpServer();
    await request(server).get('/notifications').expect(401);
    await request(server).put('/notifications/read-all').expect(401);
    await request(server).put(`/notifications/${ID}/read`).expect(401);
  });

  it('lists only my own, newest first, paged', async () => {
    const res = await request(app.getHttpServer())
      .get('/notifications?page=2&pageSize=5')
      .set('Authorization', await auth('ADMIN'))
      .expect(200);
    expect(prisma.notification.findMany).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 5,
      take: 5,
    });
    expect(res.body).toMatchObject({ total: 1, page: 2, pageSize: 5 });
    expect(res.body.data[0]).toEqual({
      id: ID,
      type: 'APPROVED',
      docType: 'INVOICE',
      docId: row.docId,
      message: row.message,
      readAt: null,
      createdAt: '2026-12-12T03:00:00.000Z',
    });
  });

  it.each([
    ['?unread=true', { userId: USER_ID, readAt: null }],
    ['?unread=false', { userId: USER_ID }],
    ['?unread=', { userId: USER_ID }],
  ])('filters with %s', async (query, where) => {
    await request(app.getHttpServer())
      .get(`/notifications${query}`)
      .set('Authorization', await auth())
      .expect(200);
    expect(prisma.notification.count).toHaveBeenCalledWith({ where });
  });

  it.each(['?unread=yes', '?pageSize=101', '?page=0', '?status=DRAFT'])(
    'rejects %s (400)',
    async (query) => {
      await request(app.getHttpServer())
        .get(`/notifications${query}`)
        .set('Authorization', await auth())
        .expect(400);
    },
  );

  it('marks one as read, only if mine and unread', async () => {
    await request(app.getHttpServer())
      .put(`/notifications/${ID}/read`)
      .set('Authorization', await auth())
      .expect(200);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: ID, userId: USER_ID, readAt: null },
      data: { readAt: expect.any(Date) },
    });
    expect(prisma.notification.findFirst).toHaveBeenCalledWith({
      where: { id: ID, userId: USER_ID },
    });
  });

  it("answers 404 for another user's notification", async () => {
    prisma.notification.findFirst.mockResolvedValueOnce(null);
    await request(app.getHttpServer())
      .put(`/notifications/${ID}/read`)
      .set('Authorization', await auth())
      .expect(404);
  });

  it('answers 400 for an id that is not a UUID', async () => {
    await request(app.getHttpServer())
      .put('/notifications/abc/read')
      .set('Authorization', await auth())
      .expect(400);
  });

  it('marks all of mine as read', async () => {
    const res = await request(app.getHttpServer())
      .put('/notifications/read-all')
      .set('Authorization', await auth())
      .expect(200);
    expect(res.body).toEqual({ updated: 3 });
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });
});
