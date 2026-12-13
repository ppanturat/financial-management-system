import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ADMIN_ID, OTHER_USER_ID, USER_ID } from './invoice-fixtures.js';

const SECRET = 'test-secret';

const storedUser = (overrides: Record<string, unknown> = {}) => ({
  id: OTHER_USER_ID,
  name: 'Malee',
  email: 'malee@example.com',
  passwordHash: 'hash',
  role: 'ADMIN',
  isActive: true,
  lineUserId: null,
  lineLinkCode: null,
  lineLinkCodeExpiresAt: null,
  createdAt: new Date('2026-12-11T05:00:00.000Z'),
  updatedAt: new Date('2026-12-11T05:00:00.000Z'),
  ...overrides,
});

/** Stands in for the database: one stored Admin (OTHER_USER_ID) that the tests demote. */
function createStubPrisma() {
  const tx = {
    user: {
      findUnique: vi.fn(async (_args?: unknown) => storedUser()),
      update: vi.fn(async (args: { data: Record<string, unknown> }) =>
        storedUser(args.data),
      ),
    },
    refreshToken: {
      updateMany: vi.fn(async (_args?: unknown) => ({ count: 2 })),
    },
    activityLog: { create: vi.fn(async (_args?: unknown) => undefined) },
  };
  return {
    tx,
    // The list runs [findMany, count] as an array; updates pass a callback.
    $transaction: vi.fn(
      async (arg: ((t: typeof tx) => Promise<unknown>) | Promise<unknown>[]) =>
        Array.isArray(arg) ? Promise.all(arg) : arg(tx),
    ),
    user: {
      findMany: vi.fn(async (_args?: unknown) => [storedUser()]),
      count: vi.fn(async (_args?: unknown) => 1),
    },
  };
}

// Admin-only routes (docs/api.md "Users" and "Activity logs"): a User is refused before any
// database work, and a role change signs the user out everywhere.
describe('Users and activity logs (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: ReturnType<typeof createStubPrisma>;
  const jwt = new JwtService({});
  const tokenFor = (id: string, role: 'USER' | 'ADMIN') =>
    jwt.signAsync({ sub: id, role }, { secret: SECRET, expiresIn: 300 });
  const asUser = async () => `Bearer ${await tokenFor(USER_ID, 'USER')}`;
  const asAdmin = async () => `Bearer ${await tokenFor(ADMIN_ID, 'ADMIN')}`;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    prisma = createStubPrisma();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication();
    // The same pipe options as main.ts.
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

  it('a User gets 403 on every Admin-only route', async () => {
    const server = app.getHttpServer();
    const auth = await asUser();
    await request(server).get('/users').set('Authorization', auth).expect(403);
    await request(server)
      .post('/users')
      .set('Authorization', auth)
      .send({
        name: 'X',
        email: 'x@example.com',
        password: 'password-1',
        role: 'USER',
      })
      .expect(403);
    await request(server)
      .patch(`/users/${OTHER_USER_ID}`)
      .set('Authorization', auth)
      .send({ role: 'USER' })
      .expect(403);
    await request(server)
      .get('/activity-logs')
      .set('Authorization', auth)
      .expect(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('an Admin lists users without secret fields (200)', async () => {
    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', await asAdmin())
      .expect(200);
    expect(res.body.total).toBe(1);
    expect(Object.keys(res.body.data[0]).sort()).toEqual(
      ['email', 'id', 'isActive', 'lineLinked', 'name', 'role'].sort(),
    );
  });

  it('demoting an Admin revokes all their refresh tokens (200)', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/users/${OTHER_USER_ID}`)
      .set('Authorization', await asAdmin())
      .send({ role: 'USER' })
      .expect(200);
    expect(res.body.role).toBe('USER');
    expect(prisma.tx.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: OTHER_USER_ID, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('an Admin cannot change their own role (400)', async () => {
    prisma.tx.user.findUnique.mockResolvedValue(
      storedUser({ id: ADMIN_ID, role: 'ADMIN' }),
    );
    await request(app.getHttpServer())
      .patch(`/users/${ADMIN_ID}`)
      .set('Authorization', await asAdmin())
      .send({ role: 'USER' })
      .expect(400);
    expect(prisma.tx.user.update).not.toHaveBeenCalled();
  });
});
