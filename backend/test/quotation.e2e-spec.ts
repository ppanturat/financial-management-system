import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  ADMIN_ID,
  fakeQuotationRow,
  OTHER_USER_ID,
  QUOTATION_ID,
  USER_ID,
} from './quotation-fixtures.js';

const SECRET = 'test-secret';

/** A body that passes every rule (the docs/api.md example). */
const validBody = () => ({
  customerName: 'ABC Co., Ltd.',
  customerAddress: '123 Road, Bangkok',
  issueDate: '2026-12-11',
  validUntil: '2027-01-10',
  vatRate: '7.00',
  items: [
    { description: 'Website design', quantity: '1', unitPrice: '10000.00' },
  ],
});

/** What PUT, DELETE and the status moves read first. */
const current = (overrides: Record<string, unknown> = {}) => ({
  number: 'Q-20261211-0001',
  status: 'DRAFT',
  createdById: USER_ID,
  issueDate: new Date('2026-12-11T00:00:00.000Z'),
  ...overrides,
});

/** Stands in for the database: records calls, returns canned rows. */
function createStubPrisma() {
  const tx = {
    $queryRaw: vi.fn(async () => [{ last_number: 1 }]),
    quotation: {
      create: vi.fn(
        async (args: { data: { number: string; createdById: string } }) =>
          fakeQuotationRow({
            number: args.data.number,
            createdById: args.data.createdById,
          }),
      ),
      findUnique: vi.fn(async (_args?: unknown) => null as unknown),
      update: vi.fn(async (_args?: unknown) => fakeQuotationRow()),
      delete: vi.fn(async (_args?: unknown) => undefined),
      updateMany: vi.fn(async (_args?: unknown) => ({ count: 1 })),
      findUniqueOrThrow: vi.fn(async (_args?: unknown) =>
        fakeQuotationRow({ status: 'SUBMITTED' }),
      ),
    },
    activityLog: { create: vi.fn(async (_args?: unknown) => undefined) },
    // Read on approve for the template snapshot (D29).
    companySettings: {
      findUnique: vi.fn(async (_args?: unknown) => ({ templateConfig: {} })),
    },
    // What the real NotificationsService.notify() reads and writes in the transaction.
    user: { findMany: vi.fn(async (_args?: unknown) => [{ id: ADMIN_ID }]) },
    notification: {
      createMany: vi.fn(async (_args?: unknown) => ({ count: 1 })),
    },
  };
  return {
    tx,
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
    quotation: {
      findMany: vi.fn(async (_args?: unknown) => [fakeQuotationRow()]),
      count: vi.fn(async (_args?: unknown) => 1),
      findUnique: vi.fn(async (_args?: unknown) => null as unknown),
    },
  };
}

// The main flow of docs/api.md "Quotation" and "Edit and delete rules", through real HTTP
// with the database stubbed: create, list scoping, edit and delete rules, submit, approve, reject.
describe('Quotation (e2e)', () => {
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

  it('needs a login on every quotation route (401)', async () => {
    const server = app.getHttpServer();
    await request(server).get('/quotation').expect(401);
    await request(server).get(`/quotation/${QUOTATION_ID}`).expect(401);
    await request(server).post('/quotation').send(validBody()).expect(401);
    await request(server)
      .put(`/quotation/${QUOTATION_ID}`)
      .send(validBody())
      .expect(401);
    await request(server).delete(`/quotation/${QUOTATION_ID}`).expect(401);
    for (const action of ['submit', 'approve', 'reject']) {
      await request(server)
        .put(`/quotation/${QUOTATION_ID}/${action}`)
        .send({ reason: 'x' })
        .expect(401);
    }
  });

  describe('POST /quotation', () => {
    it('creates a DRAFT owned by the caller with backend totals, and logs it (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/quotation')
        .set('Authorization', await asUser())
        .send(validBody())
        .expect(201);
      expect(res.body).toMatchObject({
        status: 'DRAFT',
        subtotal: '10000.00',
        vatAmount: '700.00',
        total: '10700.00',
      });
      const data = prisma.tx.quotation.create.mock.calls[0][0].data;
      expect(data.createdById).toBe(USER_ID);
      expect(data.number).toMatch(/^Q-\d{8}-0001$/);
      expect(prisma.tx.activityLog.create.mock.calls[0][0]).toMatchObject({
        data: { action: 'CREATE', docType: 'QUOTATION', actorId: USER_ID },
      });
    });

    // Totals are not in the DTO, so a total sent by the client is refused, never trusted.
    it('refuses totals sent by the client and unknown fields (400)', async () => {
      await request(app.getHttpServer())
        .post('/quotation')
        .set('Authorization', await asUser())
        .send({ ...validBody(), total: '1.00' })
        .expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('refuses a body with no items (400)', async () => {
      await request(app.getHttpServer())
        .post('/quotation')
        .set('Authorization', await asUser())
        .send({ ...validBody(), items: [] })
        .expect(400);
    });
  });

  describe('GET /quotation and /quotation/:id', () => {
    it('a User lists only their own quotations; an Admin lists all', async () => {
      await request(app.getHttpServer())
        .get('/quotation')
        .set('Authorization', await asUser())
        .expect(200);
      expect(prisma.quotation.findMany.mock.calls[0][0]).toMatchObject({
        where: { createdById: USER_ID },
      });

      const res = await request(app.getHttpServer())
        .get('/quotation')
        .set('Authorization', await asAdmin())
        .expect(200);
      expect(res.body).toMatchObject({ total: 1, page: 1 });
      const adminWhere = (
        prisma.quotation.findMany.mock.calls[1][0] as {
          where: Record<string, unknown>;
        }
      ).where;
      expect(adminWhere).not.toHaveProperty('createdById');
    });

    it("a User gets 403 on another user's quotation; an Admin may read it", async () => {
      prisma.quotation.findUnique.mockResolvedValue(
        fakeQuotationRow({ createdById: OTHER_USER_ID }),
      );
      await request(app.getHttpServer())
        .get(`/quotation/${QUOTATION_ID}`)
        .set('Authorization', await asUser())
        .expect(403);
      await request(app.getHttpServer())
        .get(`/quotation/${QUOTATION_ID}`)
        .set('Authorization', await asAdmin())
        .expect(200);
    });

    it('404 when it does not exist', async () => {
      await request(app.getHttpServer())
        .get(`/quotation/${QUOTATION_ID}`)
        .set('Authorization', await asAdmin())
        .expect(404);
    });
  });

  describe('PUT and DELETE /quotation/:id (edit and delete rules)', () => {
    it.each(['DRAFT', 'REJECTED'])(
      'the owner edits and deletes a %s quotation',
      async (status) => {
        prisma.tx.quotation.findUnique.mockResolvedValue(current({ status }));
        await request(app.getHttpServer())
          .put(`/quotation/${QUOTATION_ID}`)
          .set('Authorization', await asUser())
          .send(validBody())
          .expect(200);
        await request(app.getHttpServer())
          .delete(`/quotation/${QUOTATION_ID}`)
          .set('Authorization', await asUser())
          .expect(204);
        expect(
          prisma.tx.activityLog.create.mock.calls.map((c) => c[0]),
        ).toEqual([
          expect.objectContaining({
            data: expect.objectContaining({ action: 'UPDATE' }),
          }),
          expect.objectContaining({
            data: expect.objectContaining({ action: 'DELETE' }),
          }),
        ]);
      },
    );

    it('an Admin who is not the owner gets 403 on edit and delete', async () => {
      prisma.tx.quotation.findUnique.mockResolvedValue(current());
      await request(app.getHttpServer())
        .put(`/quotation/${QUOTATION_ID}`)
        .set('Authorization', await asAdmin())
        .send(validBody())
        .expect(403);
      await request(app.getHttpServer())
        .delete(`/quotation/${QUOTATION_ID}`)
        .set('Authorization', await asAdmin())
        .expect(403);
      expect(prisma.tx.quotation.update).not.toHaveBeenCalled();
      expect(prisma.tx.quotation.delete).not.toHaveBeenCalled();
    });

    it.each(['SUBMITTED', 'APPROVED'])(
      'a %s quotation is locked for edit and delete (409)',
      async (status) => {
        prisma.tx.quotation.findUnique.mockResolvedValue(current({ status }));
        await request(app.getHttpServer())
          .put(`/quotation/${QUOTATION_ID}`)
          .set('Authorization', await asUser())
          .send(validBody())
          .expect(409);
        await request(app.getHttpServer())
          .delete(`/quotation/${QUOTATION_ID}`)
          .set('Authorization', await asUser())
          .expect(409);
        expect(prisma.tx.quotation.update).not.toHaveBeenCalled();
        expect(prisma.tx.quotation.delete).not.toHaveBeenCalled();
      },
    );

    it('404 before 403: a missing quotation is 404 for anyone', async () => {
      await request(app.getHttpServer())
        .delete(`/quotation/${QUOTATION_ID}`)
        .set('Authorization', await asAdmin())
        .expect(404);
    });
  });

  describe('PUT /quotation/:id/submit, approve and reject', () => {
    const act = (
      action: 'submit' | 'approve' | 'reject',
      auth: string,
      body?: Record<string, unknown>,
    ) =>
      request(app.getHttpServer())
        .put(`/quotation/${QUOTATION_ID}/${action}`)
        .set('Authorization', auth)
        .send(body);

    it('submit: the owner moves DRAFT to SUBMITTED, it is logged and the admins are notified', async () => {
      prisma.tx.quotation.findUnique.mockResolvedValue(current());
      const res = await act('submit', await asUser()).expect(200);
      expect(res.body.status).toBe('SUBMITTED');
      expect(prisma.tx.activityLog.create.mock.calls[0][0]).toMatchObject({
        data: { action: 'SUBMIT', docType: 'QUOTATION', actorId: USER_ID },
      });
      expect(prisma.tx.notification.createMany.mock.calls[0][0]).toMatchObject({
        data: [{ userId: ADMIN_ID, type: 'SUBMITTED', docId: QUOTATION_ID }],
      });
    });

    it('submit: only the owner, so an Admin who is not the owner gets 403', async () => {
      prisma.tx.quotation.findUnique.mockResolvedValue(current());
      await act('submit', await asAdmin()).expect(403);
      expect(prisma.tx.quotation.updateMany).not.toHaveBeenCalled();
    });

    it('approve and reject are Admin only (403 for a User)', async () => {
      await act('approve', await asUser()).expect(403);
      await act('reject', await asUser(), { reason: 'No' }).expect(403);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('approve: SUBMITTED -> APPROVED, saves the template snapshot and notifies the owner', async () => {
      prisma.tx.quotation.findUnique.mockResolvedValue(
        current({ status: 'SUBMITTED' }),
      );
      prisma.tx.quotation.findUniqueOrThrow.mockResolvedValue(
        fakeQuotationRow({ status: 'APPROVED' }),
      );
      const res = await act('approve', await asAdmin()).expect(200);
      expect(res.body.status).toBe('APPROVED');
      const update = prisma.tx.quotation.updateMany.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(update.data).toHaveProperty('templateSnapshot');
      expect(prisma.tx.notification.createMany.mock.calls[0][0]).toMatchObject({
        data: [{ userId: USER_ID, type: 'APPROVED' }],
      });
    });

    it('reject: needs a reason (400), then SUBMITTED -> REJECTED with the reason logged', async () => {
      await act('reject', await asAdmin(), {}).expect(400);
      prisma.tx.quotation.findUnique.mockResolvedValue(
        current({ status: 'SUBMITTED' }),
      );
      await act('reject', await asAdmin(), { reason: 'Wrong price' }).expect(
        200,
      );
      expect(prisma.tx.activityLog.create.mock.calls[0][0]).toMatchObject({
        data: { action: 'REJECT', details: { reason: 'Wrong price' } },
      });
    });

    it.each([
      ['approve', 'DRAFT'],
      ['approve', 'APPROVED'],
      ['submit', 'SUBMITTED'],
      ['submit', 'APPROVED'],
    ] as const)('%s: refuses a %s quotation (409)', async (action, status) => {
      prisma.tx.quotation.findUnique.mockResolvedValue(current({ status }));
      const auth = action === 'approve' ? await asAdmin() : await asUser();
      await act(action, auth).expect(409);
      expect(prisma.tx.quotation.updateMany).not.toHaveBeenCalled();
    });

    it('409 when another admin moved it first (the conditional update matches nothing)', async () => {
      prisma.tx.quotation.findUnique.mockResolvedValue(
        current({ status: 'SUBMITTED' }),
      );
      prisma.tx.quotation.updateMany.mockResolvedValue({ count: 0 });
      await act('approve', await asAdmin()).expect(409);
      expect(prisma.tx.notification.createMany).not.toHaveBeenCalled();
    });
  });
});
