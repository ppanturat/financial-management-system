import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ADMIN_ID, INVOICE_ID, USER_ID } from './invoice-fixtures.js';
import { fakeReceiptRow, RECEIPT_ID } from './receipt-fixtures.js';

const SECRET = 'test-secret';

/** A body that passes every rule (the docs/api.md example). */
const validBody = () => ({
  invoiceId: INVOICE_ID,
  receiptDate: '2026-12-12',
  paymentDate: '2026-12-12',
  amount: '10700.00',
  paymentMethod: 'BANK_TRANSFER',
  transactionRef: 'TX123',
  receivedBy: 'Somchai',
});

/** The same body without invoiceId: what PUT takes. */
const editBody = () => {
  const { invoiceId: _invoiceId, ...rest } = validBody();
  return rest;
};

/** Stands in for the database: an APPROVED invoice of 10700.00 owned by USER_ID, no other receipts. */
function createStubPrisma() {
  const tx = {
    $queryRaw: vi.fn(async () => [{ last_number: 1 }]),
    receipt: {
      aggregate: vi.fn(async (_args?: unknown) => ({
        _sum: { amount: null as unknown },
      })),
      create: vi.fn(
        async (args: { data: { number: string; createdById: string } }) =>
          fakeReceiptRow({
            number: args.data.number,
            createdById: args.data.createdById,
            amount: new Prisma.Decimal('10700'),
          }),
      ),
      findUnique: vi.fn(async (_args?: unknown) => null as unknown),
    },
    activityLog: { create: vi.fn(async (_args?: unknown) => undefined) },
  };
  return {
    tx,
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
    invoice: {
      findUnique: vi.fn(async (_args?: unknown) => ({
        id: INVOICE_ID,
        number: 'INV-20261211-0001',
        status: 'APPROVED',
        total: new Prisma.Decimal('10700'),
        createdById: USER_ID,
        customerName: 'ABC Co., Ltd.',
        customerAddress: null,
        customerContact: null,
        customerTaxId: null,
      })),
    },
    receipt: {
      findMany: vi.fn(async (_args?: unknown) => [fakeReceiptRow()]),
      count: vi.fn(async (_args?: unknown) => 1),
      findUnique: vi.fn(async (_args?: unknown) => null as unknown),
    },
  };
}

describe('Receipt (e2e)', () => {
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

  it('needs a login on every receipt route (401)', async () => {
    const server = app.getHttpServer();
    await request(server).get('/receipt').expect(401);
    await request(server).get(`/receipt/${RECEIPT_ID}`).expect(401);
    await request(server).post('/receipt').send(validBody()).expect(401);
    await request(server)
      .put(`/receipt/${RECEIPT_ID}`)
      .send(editBody())
      .expect(401);
    await request(server).delete(`/receipt/${RECEIPT_ID}`).expect(401);
    for (const action of ['submit', 'approve', 'reject']) {
      await request(server)
        .put(`/receipt/${RECEIPT_ID}/${action}`)
        .send({ reason: 'x' })
        .expect(401);
    }
  });

  describe('POST /receipt', () => {
    it('creates a DRAFT with the invoice number and a 2-decimal amount (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/receipt')
        .set('Authorization', await asUser())
        .send(validBody())
        .expect(201);
      expect(res.body).toMatchObject({
        number: expect.stringMatching(/^RC-\d{8}-\d{4}$/),
        status: 'DRAFT',
        invoiceId: INVOICE_ID,
        invoiceNumber: 'INV-20261211-0001',
        amount: '10700.00',
        paymentMethod: 'BANK_TRANSFER',
        createdBy: { id: USER_ID },
      });
    });

    it.each([
      ['amount 0', { amount: '0' }],
      ['amount as a JSON number', { amount: 10700 }],
      ['amount with 3 decimals', { amount: '1.234' }],
      ['a negative amount', { amount: '-5.00' }],
      ['an unknown payment method', { paymentMethod: 'CHEQUE' }],
      ['an invoiceId that is not a uuid', { invoiceId: 'abc' }],
      ['a bad paymentDate', { paymentDate: '12/12/2026' }],
      ['a customer field (copied from the invoice)', { customerName: 'X' }],
      ['a status', { status: 'APPROVED' }],
    ])('400 for %s', async (_label, patch) => {
      await request(app.getHttpServer())
        .post('/receipt')
        .set('Authorization', await asUser())
        .send({ ...validBody(), ...patch })
        .expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('400 without paymentDate or amount', async () => {
      const { paymentDate: _p, amount: _a, ...rest } = validBody();
      await request(app.getHttpServer())
        .post('/receipt')
        .set('Authorization', await asUser())
        .send(rest)
        .expect(400);
    });

    it('409 when the amount is more than is left on the invoice', async () => {
      prisma.tx.receipt.aggregate.mockResolvedValueOnce({
        _sum: { amount: new Prisma.Decimal('0.01') },
      });
      const res = await request(app.getHttpServer())
        .post('/receipt')
        .set('Authorization', await asUser())
        .send(validBody())
        .expect(409);
      expect(res.body.message).toMatch(/Only 10699\.99/);
    });
  });

  it('PUT refuses to move a receipt to another invoice (400)', async () => {
    await request(app.getHttpServer())
      .put(`/receipt/${RECEIPT_ID}`)
      .set('Authorization', await asUser())
      .send(validBody())
      .expect(400);
  });

  it('only an admin approves or rejects (403 for a User)', async () => {
    for (const action of ['approve', 'reject']) {
      await request(app.getHttpServer())
        .put(`/receipt/${RECEIPT_ID}/${action}`)
        .set('Authorization', await asUser())
        .send({ reason: 'x' })
        .expect(403);
    }
  });

  it('reject needs a reason (400)', async () => {
    await request(app.getHttpServer())
      .put(`/receipt/${RECEIPT_ID}/reject`)
      .set('Authorization', await asAdmin())
      .send({})
      .expect(400);
  });

  describe('GET /receipt', () => {
    it('lists with paging; ?invoiceId= adds the filter, blank means none', async () => {
      const res = await request(app.getHttpServer())
        .get(`/receipt?invoiceId=${INVOICE_ID}`)
        .set('Authorization', await asUser())
        .expect(200);
      expect(res.body).toMatchObject({ total: 1, page: 1, pageSize: 20 });
      expect(res.body.data[0]).toMatchObject({ id: RECEIPT_ID });
      expect((prisma.receipt.findMany.mock.calls[0][0] as any).where).toEqual({
        createdById: USER_ID,
        invoiceId: INVOICE_ID,
      });

      await request(app.getHttpServer())
        .get('/receipt?invoiceId=')
        .set('Authorization', await asUser())
        .expect(200);
      expect((prisma.receipt.findMany.mock.calls[1][0] as any).where).toEqual({
        createdById: USER_ID,
      });
    });

    it('400 for an invoiceId that is not a uuid, and for a bad id in the path', async () => {
      await request(app.getHttpServer())
        .get('/receipt?invoiceId=abc')
        .set('Authorization', await asUser())
        .expect(400);
      await request(app.getHttpServer())
        .get('/receipt/abc')
        .set('Authorization', await asUser())
        .expect(400);
    });
  });
});
