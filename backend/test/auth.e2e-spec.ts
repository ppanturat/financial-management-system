import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createFakePrisma } from './fake-prisma.js';

function refreshCookie(res: request.Response): string {
  const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = raw.find((c) => c.startsWith('refresh_token='));
  if (!cookie) throw new Error('no refresh_token cookie');
  return cookie;
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: ReturnType<typeof createFakePrisma>;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = 'test-secret';
    prisma = createFakePrisma();
    prisma.addUser({
      email: 'admin@example.com',
      password: 'pw123456',
      role: 'ADMIN',
      name: 'Ann',
    });
    prisma.addUser({
      email: 'off@example.com',
      password: 'pw123456',
      isActive: false,
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('login -> me -> refresh (rotates) -> logout', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@example.com', password: 'pw123456' })
      .expect(200);
    expect(login.body.user).toEqual({
      id: expect.any(String),
      name: 'Ann',
      email: 'admin@example.com',
      role: 'ADMIN',
      isActive: true,
      lineLinked: false,
    });
    expect(login.body).not.toHaveProperty('refreshToken');
    const cookie = refreshCookie(login);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
    expect(cookie).toMatch(/Max-Age=604800/);

    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body.email).toBe('admin@example.com');

    const oldPair = cookie.split(';')[0];
    const refreshed = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', oldPair)
      .expect(200);
    const newPair = refreshCookie(refreshed).split(';')[0];
    expect(newPair).not.toBe(oldPair);
    expect(refreshed.body.accessToken).toEqual(expect.any(String));

    // Old token is revoked.
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', oldPair)
      .expect(401);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .set('Cookie', newPair)
      .expect(204);
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', newPair)
      .expect(401);
  });

  it('401 for wrong password, 403 for inactive, 400 for bad body', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@example.com', password: 'wrong' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'off@example.com', password: 'pw123456' })
      .expect(403);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'not-an-email', password: 'x', extra: 1 })
      .expect(400);
  });

  it('protects routes by default; /health stays public', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
    await request(app.getHttpServer()).post('/auth/refresh').expect(401);
    await request(app.getHttpServer()).get('/health').expect(200);
  });
});
