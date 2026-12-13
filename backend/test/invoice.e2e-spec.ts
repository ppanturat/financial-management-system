import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  ADMIN_ID,
  fakeInvoiceRow,
  fakeQuotationRow,
  INVOICE_ID,
  OTHER_USER_ID,
  QUOTATION_ID,
  USER_ID,
} from './invoice-fixtures.js';

const SECRET = 'test-secret';

/** A body that passes every rule (the docs/api.md example plus the invoice fields). */
const validBody = () => ({
  customerName: 'ABC Co., Ltd.',
  customerAddress: '123 Road, Bangkok',
  customerContact: 'abc@example.com',
  customerTaxId: '0105500000000',
  issueDate: '2026-12-11',
  dueDate: '2027-01-10',
  paymentTerms: 'Within 30 days',
  vatRate: '7.00',
  notes: '',
  items: [
    { description: 'Website design', quantity: '1', unitPrice: '10000.00' },
  ],
});

/** What PUT and DELETE read first: the owner, the status, the issue date and the quotation's id and subtotal. */
const changeableRow = (overrides: Record<string, unknown> = {}) => ({
  number: 'INV-20261211-0001',
  status: 'DRAFT',
  createdById: USER_ID,
  issueDate: new Date('2026-12-11T00:00:00.000Z'),
  quotation: null,
  ...overrides,
});

/** Stands in for the database: records calls, returns canned rows. */
function createStubPrisma() {
  const tx = {
    $queryRaw: vi.fn(async () => [{ last_number: 1 }]),
    invoice: {
      create: vi.fn(
        async (args: {
          data: { number: string; createdById: string; quotationId?: string };
        }) =>
          fakeInvoiceRow({
            number: args.data.number,
            createdById: args.data.createdById,
            quotationId: args.data.quotationId ?? null,
          }),
      ),
      aggregate: vi.fn(async (_args?: unknown) => ({
        _sum: { subtotal: null as unknown },
      })),
      findUnique: vi.fn(async (_args?: unknown) => null as unknown),
      update: vi.fn(
        async (args: { where: { id: string }; data: Record<string, any> }) =>
          fakeInvoiceRow({ id: args.where.id }),
      ),
      delete: vi.fn(async (_args?: unknown) => undefined),
      updateMany: vi.fn(async (_args?: unknown) => ({ count: 1 })),
      findUniqueOrThrow: vi.fn(async (args: { select?: unknown }) =>
        // The cap re-reads the subtotal with a select; the detail has an include.
        args.select
          ? { subtotal: new Prisma.Decimal('4000') }
          : fakeInvoiceRow({ status: 'SUBMITTED' }),
      ),
    },
    activityLog: { create: vi.fn(async (_args?: unknown) => undefined) },
    // Read on approve for the template snapshot (D29).
    companySettings: {
      findUnique: vi.fn(async (_args?: unknown) => ({
        templateConfig: { titles: { invoice: 'TAX INVOICE' } },
      })),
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
    invoice: {
      findMany: vi.fn(async (_args?: unknown) => [] as unknown[]),
      count: vi.fn(async (_args?: unknown) => 0),
      findUnique: vi.fn(async (_args?: unknown) => null as unknown),
    },
    quotation: {
      findUnique: vi.fn(async (_args?: unknown) => null as unknown),
    },
  };
}

describe('Invoice (e2e)', () => {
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
    // The same pipe options as main.ts (transform is needed for the list query numbers).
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

  describe('login', () => {
    it('is required on every invoice route (401)', async () => {
      const server = app.getHttpServer();
      await request(server).get('/invoice').expect(401);
      await request(server).get(`/invoice/${INVOICE_ID}`).expect(401);
      await request(server).post('/invoice').send(validBody()).expect(401);
      await request(server)
        .put(`/invoice/${INVOICE_ID}`)
        .send(validBody())
        .expect(401);
      await request(server).delete(`/invoice/${INVOICE_ID}`).expect(401);
      for (const action of ['submit', 'approve', 'reject']) {
        await request(server)
          .put(`/invoice/${INVOICE_ID}/${action}`)
          .send({ reason: 'x' })
          .expect(401);
      }
    });
  });

  describe('POST /invoice', () => {
    it('creates a DRAFT, owned by the caller, with server-calculated totals (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/invoice')
        .set('Authorization', await asUser())
        .send(validBody())
        .expect(201);
      expect(res.body).toMatchObject({
        number: expect.stringMatching(/^INV-\d{8}-\d{4}$/),
        status: 'DRAFT',
        subtotal: '10000.00',
        vatAmount: '700.00',
        total: '10700.00',
        paidAmount: '0.00',
        issueDate: '2026-12-11',
        dueDate: '2027-01-10',
        createdBy: { id: USER_ID, name: expect.any(String) },
        items: [{ lineNo: 1, lineTotal: '10000.00' }],
      });
      expect(prisma.tx.invoice.create.mock.calls[0][0].data.createdById).toBe(
        USER_ID,
      );
    });

    it('answers in the docs/api.md error format and touches no database (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/invoice')
        .set('Authorization', await asUser())
        .send({ ...validBody(), total: '1.00' })
        .expect(400);
      expect(res.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
      expect(JSON.stringify(res.body.message)).toContain('total');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each([
      ['a client-sent number', { number: 'INV-1' }],
      ['a client-sent status', { status: 'APPROVED' }],
      ['a quotationId', { quotationId: INVOICE_ID }],
      ['no lines', { items: [] }],
      [
        'a third decimal',
        { items: [{ description: 'x', quantity: '1.005', unitPrice: '1' }] },
      ],
      [
        'a JSON number instead of a string',
        { items: [{ description: 'x', quantity: 1, unitPrice: '1' }] },
      ],
      ['a date that does not exist', { dueDate: '2026-02-30' }],
      ['a VAT rate above 100', { vatRate: '101' }],
    ])('rejects %s (400)', async (_name, patch) => {
      await request(app.getHttpServer())
        .post('/invoice')
        .set('Authorization', await asUser())
        .send({ ...validBody(), ...patch })
        .expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a due date before the issue date, with the reason (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/invoice')
        .set('Authorization', await asUser())
        .send({ ...validBody(), dueDate: '2026-12-10' })
        .expect(400);
      expect(res.body.message).toContain('dueDate');
    });

    it('rejects amounts that would overflow the database column, with the reason (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/invoice')
        .set('Authorization', await asUser())
        .send({
          ...validBody(),
          items: [
            { description: 'x', quantity: '9999999999.99', unitPrice: '2' },
          ],
        })
        .expect(400);
      expect(res.body.message).toContain('too large');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a subtotal of 0 with a clear message, but allows one free line (D27)', async () => {
      const res = await request(app.getHttpServer())
        .post('/invoice')
        .set('Authorization', await asUser())
        .send({
          ...validBody(),
          items: [
            { description: 'Free setup', quantity: '1', unitPrice: '0' },
            { description: 'Free support', quantity: '2', unitPrice: '0.00' },
          ],
        })
        .expect(400);
      expect(res.body.message).toContain('The subtotal must be above 0.00');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      await request(app.getHttpServer())
        .post('/invoice')
        .set('Authorization', await asUser())
        .send({
          ...validBody(),
          items: [
            { description: 'Website', quantity: '1', unitPrice: '1000.00' },
            { description: 'Free setup', quantity: '1', unitPrice: '0' },
          ],
        })
        .expect(201);
    });
  });

  describe('GET /invoice', () => {
    it('accepts the empty filters from docs/api.md and scopes a User to their own invoices', async () => {
      prisma.invoice.findMany.mockResolvedValue([fakeInvoiceRow()]);
      prisma.invoice.count.mockResolvedValue(1);
      const res = await request(app.getHttpServer())
        .get('/invoice?page=1&pageSize=20&status=&search=')
        .set('Authorization', await asUser())
        .expect(200);
      expect(res.body).toMatchObject({ total: 1, page: 1, pageSize: 20 });
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).not.toHaveProperty('items');
      expect(res.body.data[0].paidAmount).toBe('0.00');
      expect(prisma.invoice.findMany.mock.calls[0][0]).toMatchObject({
        where: { createdById: USER_ID },
        skip: 0,
        take: 20,
      });
    });

    it('lets an Admin see all invoices', async () => {
      await request(app.getHttpServer())
        .get('/invoice')
        .set('Authorization', await asAdmin())
        .expect(200);
      expect(prisma.invoice.findMany.mock.calls[0][0]).toMatchObject({
        where: {},
      });
    });

    it('passes the status filter and the search text on', async () => {
      await request(app.getHttpServer())
        .get('/invoice?status=SUBMITTED&search=abc&page=2&pageSize=5')
        .set('Authorization', await asUser())
        .expect(200);
      const args = prisma.invoice.findMany.mock.calls[0][0] as any;
      expect(args.where.createdById).toBe(USER_ID);
      expect(args.where.status).toBe('SUBMITTED');
      expect(args.where.OR).toHaveLength(2);
      expect(args).toMatchObject({ skip: 5, take: 5 });
    });

    it.each([
      ['an unknown status', 'status=DONE'],
      ['a page size above 100', 'pageSize=1000'],
      ['page 0', 'page=0'],
      ['a parameter it does not know', 'sort=total'],
    ])('rejects %s (400)', async (_name, query) => {
      await request(app.getHttpServer())
        .get(`/invoice?${query}`)
        .set('Authorization', await asUser())
        .expect(400);
      expect(prisma.invoice.findMany).not.toHaveBeenCalled();
    });
  });

  describe('GET /invoice/:id', () => {
    it('returns your own invoice with its lines (200)', async () => {
      prisma.invoice.findUnique.mockResolvedValue(fakeInvoiceRow());
      const res = await request(app.getHttpServer())
        .get(`/invoice/${INVOICE_ID}`)
        .set('Authorization', await asUser())
        .expect(200);
      expect(res.body.id).toBe(INVOICE_ID);
      expect(res.body.items).toHaveLength(1);
    });

    it('lets an Admin read another user’s invoice (200)', async () => {
      prisma.invoice.findUnique.mockResolvedValue(
        fakeInvoiceRow({ createdById: OTHER_USER_ID }),
      );
      await request(app.getHttpServer())
        .get(`/invoice/${INVOICE_ID}`)
        .set('Authorization', await asAdmin())
        .expect(200);
    });

    it('refuses another user’s invoice (403)', async () => {
      prisma.invoice.findUnique.mockResolvedValue(
        fakeInvoiceRow({ createdById: OTHER_USER_ID }),
      );
      await request(app.getHttpServer())
        .get(`/invoice/${INVOICE_ID}`)
        .set('Authorization', await asUser())
        .expect(403);
    });

    it('answers 404 for an invoice that does not exist', async () => {
      await request(app.getHttpServer())
        .get(`/invoice/${INVOICE_ID}`)
        .set('Authorization', await asUser())
        .expect(404);
    });

    it('answers 400, not a database error, for an id that is not a UUID', async () => {
      await request(app.getHttpServer())
        .get('/invoice/not-a-uuid')
        .set('Authorization', await asUser())
        .expect(400);
      expect(prisma.invoice.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('POST /invoice/from-quotation/:quotationId', () => {
    const url = `/invoice/from-quotation/${QUOTATION_ID}`;
    const created = () =>
      prisma.tx.invoice.create.mock.calls[0][0].data as Record<string, any>;

    it('is refused without a login (401)', async () => {
      await request(app.getHttpServer()).post(url).expect(401);
    });

    it('creates a DRAFT copy of an approved quotation, with no body at all (201)', async () => {
      prisma.quotation.findUnique.mockResolvedValue(fakeQuotationRow());
      const res = await request(app.getHttpServer())
        .post(url)
        .set('Authorization', await asUser())
        .expect(201);
      expect(res.body).toMatchObject({
        status: 'DRAFT',
        quotationId: QUOTATION_ID,
        number: expect.stringMatching(/^INV-\d{8}-\d{4}$/),
      });
      const data = created();
      expect(data).toMatchObject({
        quotationId: QUOTATION_ID,
        createdById: USER_ID,
        customerName: 'ABC Co., Ltd.',
        notes: null,
        paymentTerms: 'Within 30 days',
      });
      expect(data.total.toFixed(2)).toBe('10700.00');
      const days = (data.dueDate.getTime() - data.issueDate.getTime()) / 864e5;
      expect(days).toBe(30);
    });

    it('invoices part of the quotation as one summary line (201)', async () => {
      prisma.quotation.findUnique.mockResolvedValue(fakeQuotationRow());
      await request(app.getHttpServer())
        .post(url)
        .set('Authorization', await asUser())
        .send({ percent: '40.00' })
        .expect(201);
      const data = created();
      expect(data.subtotal.toFixed(2)).toBe('4000.00');
      expect(data.total.toFixed(2)).toBe('4280.00');
      expect(data.items.create).toHaveLength(1);
      expect(data.items.create[0].description).toBe(
        '40.00% of quotation Q-20261210-0001',
      );
    });

    it.each([
      ['a percent of 0', { percent: '0' }],
      ['a percent above 100', { percent: '100.01' }],
      ['a third decimal', { percent: '12.345' }],
      ['a JSON number instead of a string', { percent: 40 }],
      ['text', { percent: 'abc' }],
      ['any other field', { total: '1.00' }],
    ])('rejects %s (400)', async (_name, body) => {
      await request(app.getHttpServer())
        .post(url)
        .set('Authorization', await asUser())
        .send(body)
        .expect(400);
      expect(prisma.quotation.findUnique).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('answers 400, not a database error, for a quotation id that is not a UUID', async () => {
      await request(app.getHttpServer())
        .post('/invoice/from-quotation/not-a-uuid')
        .set('Authorization', await asUser())
        .expect(400);
      expect(prisma.quotation.findUnique).not.toHaveBeenCalled();
    });

    it('answers 404 for a quotation that does not exist', async () => {
      await request(app.getHttpServer())
        .post(url)
        .set('Authorization', await asUser())
        .expect(404);
    });

    it('refuses another user’s quotation (403)', async () => {
      prisma.quotation.findUnique.mockResolvedValue(
        fakeQuotationRow({ createdById: OTHER_USER_ID }),
      );
      await request(app.getHttpServer())
        .post(url)
        .set('Authorization', await asUser())
        .expect(403);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('lets an Admin convert it; the invoice stays the owner’s and the log names the Admin (201)', async () => {
      prisma.quotation.findUnique.mockResolvedValue(fakeQuotationRow());
      await request(app.getHttpServer())
        .post(url)
        .set('Authorization', await asAdmin())
        .expect(201);
      expect(created().createdById).toBe(USER_ID);
      expect(
        (
          prisma.tx.activityLog.create.mock.calls[0][0] as {
            data: { actorId: string };
          }
        ).data.actorId,
      ).toBe(ADMIN_ID);
    });

    it('refuses a quotation that is not approved yet (409)', async () => {
      prisma.quotation.findUnique.mockResolvedValue(
        fakeQuotationRow({ status: 'SUBMITTED' }),
      );
      const res = await request(app.getHttpServer())
        .post(url)
        .set('Authorization', await asUser())
        .expect(409);
      expect(res.body.message).toContain('APPROVED');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('refuses an invoice that would go over the quotation, with what is left (409)', async () => {
      prisma.quotation.findUnique.mockResolvedValue(fakeQuotationRow());
      prisma.tx.invoice.aggregate.mockResolvedValue({
        _sum: { subtotal: new Prisma.Decimal('6000.01') },
      });
      const res = await request(app.getHttpServer())
        .post(url)
        .set('Authorization', await asUser())
        .send({ percent: '40' })
        .expect(409);
      expect(res.body.message).toContain('left to invoice');
      expect(prisma.tx.invoice.create).not.toHaveBeenCalled();
    });

    it('is documented in Swagger with an optional percent body', () => {
      const doc = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().addBearerAuth().build(),
      );
      expect(doc.paths['/invoice/from-quotation/{quotationId}']).toHaveProperty(
        'post',
      );
      expect(Object.keys(doc.components?.schemas ?? {})).toContain(
        'FromQuotationDto',
      );
    });
  });

  describe('PUT /invoice/:id', () => {
    const url = `/invoice/${INVOICE_ID}`;
    // Not async: the caller chains .expect(...) on the request.
    const put = (auth: string, body: Record<string, unknown> = validBody()) =>
      request(app.getHttpServer())
        .put(url)
        .set('Authorization', auth)
        .send(body);

    it('replaces the invoice with server-calculated totals (200)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(changeableRow());
      const res = await put(await asUser(), {
        ...validBody(),
        items: [{ description: 'Hosting', quantity: '2', unitPrice: '500.00' }],
      }).expect(200);
      expect(res.body).toMatchObject({ id: INVOICE_ID, status: 'DRAFT' });
      const { where, data } = prisma.tx.invoice.update.mock.calls[0][0];
      expect(where).toEqual({
        id: INVOICE_ID,
        status: { in: ['DRAFT', 'REJECTED'] },
      });
      expect(data.subtotal.toFixed(2)).toBe('1000.00');
      expect(data.vatAmount.toFixed(2)).toBe('70.00');
      expect(data.total.toFixed(2)).toBe('1070.00');
    });

    it.each([
      ['a client-sent number', { number: 'INV-1' }],
      ['a client-sent status', { status: 'APPROVED' }],
      ['a quotationId', { quotationId: QUOTATION_ID }],
      ['a client-sent total', { total: '1.00' }],
      ['no lines', { items: [] }],
      ['a due date before the issue date', { dueDate: '2026-12-10' }],
    ])('rejects %s (400)', async (_name, patch) => {
      await put(await asUser(), { ...validBody(), ...patch }).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('answers 400, not a database error, for an id that is not a UUID', async () => {
      await request(app.getHttpServer())
        .put('/invoice/not-a-uuid')
        .set('Authorization', await asUser())
        .send(validBody())
        .expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('answers 404 for an invoice that does not exist', async () => {
      await put(await asUser()).expect(404);
    });

    it('refuses another user’s invoice, and an Admin as well (403)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({ createdById: OTHER_USER_ID }),
      );
      await put(await asUser()).expect(403);
      await put(await asAdmin()).expect(403);
      expect(prisma.tx.invoice.update).not.toHaveBeenCalled();
    });

    it.each(['SUBMITTED', 'APPROVED'])(
      'refuses a %s invoice (409)',
      async (status) => {
        prisma.tx.invoice.findUnique.mockResolvedValue(
          changeableRow({ status }),
        );
        await put(await asUser()).expect(409);
        expect(prisma.tx.invoice.update).not.toHaveBeenCalled();
      },
    );

    it('refuses a save that would put its quotation over the cap, with what is left (409)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({
          quotation: {
            id: QUOTATION_ID,
            subtotal: new Prisma.Decimal('10000'),
          },
        }),
      );
      prisma.tx.invoice.aggregate.mockResolvedValue({
        _sum: { subtotal: new Prisma.Decimal('6000.01') },
      });
      const res = await put(await asUser(), {
        ...validBody(),
        items: [{ description: 'Part', quantity: '1', unitPrice: '4000.00' }],
      }).expect(409);
      expect(res.body.message).toContain('left to invoice');
      expect(prisma.tx.invoice.update).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /invoice/:id', () => {
    const url = `/invoice/${INVOICE_ID}`;
    // Not async: the caller chains .expect(...) on the request.
    const del = (auth: string) =>
      request(app.getHttpServer()).delete(url).set('Authorization', auth);

    it('deletes a DRAFT invoice and answers 204 with no body', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(changeableRow());
      const res = await del(await asUser()).expect(204);
      expect(res.text).toBe('');
      expect(prisma.tx.invoice.delete).toHaveBeenCalledTimes(1);
      expect(
        (
          prisma.tx.activityLog.create.mock.calls[0][0] as {
            data: { action: string };
          }
        ).data.action,
      ).toBe('DELETE');
    });

    it('deletes a REJECTED invoice (204)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({ status: 'REJECTED' }),
      );
      await del(await asUser()).expect(204);
    });

    it('answers 400, not a database error, for an id that is not a UUID', async () => {
      await request(app.getHttpServer())
        .delete('/invoice/not-a-uuid')
        .set('Authorization', await asUser())
        .expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('answers 404 for an invoice that does not exist', async () => {
      await del(await asUser()).expect(404);
    });

    it('refuses another user’s invoice, and an Admin as well (403)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({ createdById: OTHER_USER_ID }),
      );
      await del(await asUser()).expect(403);
      await del(await asAdmin()).expect(403);
      expect(prisma.tx.invoice.delete).not.toHaveBeenCalled();
    });

    it.each(['SUBMITTED', 'APPROVED'])(
      'refuses a %s invoice (409)',
      async (status) => {
        prisma.tx.invoice.findUnique.mockResolvedValue(
          changeableRow({ status }),
        );
        await del(await asUser()).expect(409);
        expect(prisma.tx.invoice.delete).not.toHaveBeenCalled();
      },
    );
  });

  describe('PUT /invoice/:id/submit, approve and reject', () => {
    // Not async: the caller chains .expect(...) on the request.
    const act = (
      action: 'submit' | 'approve' | 'reject',
      auth: string,
      body?: Record<string, unknown>,
    ) =>
      request(app.getHttpServer())
        .put(`/invoice/${INVOICE_ID}/${action}`)
        .set('Authorization', auth)
        .send(body);
    const over = () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({
          status: 'REJECTED',
          quotation: {
            id: QUOTATION_ID,
            subtotal: new Prisma.Decimal('10000'),
          },
        }),
      );
      prisma.tx.invoice.aggregate.mockResolvedValue({
        _sum: { subtotal: new Prisma.Decimal('6000.01') },
      });
    };

    it('submit: DRAFT -> SUBMITTED for the owner, logs it and notifies the admins (200)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(changeableRow());
      const res = await act('submit', await asUser()).expect(200);
      expect(res.body).toMatchObject({ id: INVOICE_ID, status: 'SUBMITTED' });
      expect(prisma.tx.invoice.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.tx.activityLog.create.mock.calls[0][0]).toMatchObject({
        data: { action: 'SUBMIT', docType: 'INVOICE', actorId: USER_ID },
      });
      expect(prisma.tx.user.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.tx.notification.createMany.mock.calls[0][0]).toMatchObject({
        data: [
          {
            userId: ADMIN_ID,
            type: 'SUBMITTED',
            docType: 'INVOICE',
            docId: INVOICE_ID,
          },
        ],
      });
    });

    it('submit: a REJECTED invoice that still fits its quotation goes through (200)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({
          status: 'REJECTED',
          quotation: {
            id: QUOTATION_ID,
            subtotal: new Prisma.Decimal('10000'),
          },
        }),
      );
      prisma.tx.invoice.aggregate.mockResolvedValue({
        _sum: { subtotal: new Prisma.Decimal('6000.00') },
      });
      await act('submit', await asUser()).expect(200);
      expect(prisma.tx.invoice.updateMany).toHaveBeenCalledTimes(1);
    });

    it('submit: a REJECTED invoice that would put its quotation over the cap is refused, with what is left (409)', async () => {
      over();
      const res = await act('submit', await asUser()).expect(409);
      expect(res.body.message).toContain('left to invoice');
      expect(prisma.tx.invoice.updateMany).not.toHaveBeenCalled();
      expect(prisma.tx.notification.createMany).not.toHaveBeenCalled();
    });

    it('submit: refuses another user, and an Admin who is not the owner (403)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({ createdById: OTHER_USER_ID }),
      );
      await act('submit', await asUser()).expect(403);
      await act('submit', await asAdmin()).expect(403);
      expect(prisma.tx.invoice.updateMany).not.toHaveBeenCalled();
    });

    it.each(['SUBMITTED', 'APPROVED'])(
      'submit: refuses a %s invoice (409)',
      async (status) => {
        prisma.tx.invoice.findUnique.mockResolvedValue(
          changeableRow({ status }),
        );
        await act('submit', await asUser()).expect(409);
        expect(prisma.tx.invoice.updateMany).not.toHaveBeenCalled();
      },
    );

    it('approve: an Admin moves SUBMITTED -> APPROVED and the owner is notified (200)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({ status: 'SUBMITTED' }),
      );
      await act('approve', await asAdmin()).expect(200);
      expect(prisma.tx.invoice.updateMany.mock.calls[0][0]).toMatchObject({
        data: {
          status: 'APPROVED',
          approvedById: ADMIN_ID,
          // D29: the approved invoice keeps the company template as it is now.
          templateSnapshot: { titles: { invoice: 'TAX INVOICE' }, accentColor: '#12352B' },
        },
      });
      // Only the owner is looked up, for the email and LINE sends.
      expect(prisma.tx.user.findMany).toHaveBeenCalledWith({
        where: { id: USER_ID, isActive: true },
        select: { id: true, email: true, lineUserId: true },
      });
      expect(prisma.tx.notification.createMany.mock.calls[0][0]).toMatchObject({
        data: [{ userId: USER_ID, type: 'APPROVED' }],
      });
    });

    it('approve: does not look at the cap, even for numbers that would be over', async () => {
      over();
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({
          status: 'SUBMITTED',
          quotation: {
            id: QUOTATION_ID,
            subtotal: new Prisma.Decimal('10000'),
          },
        }),
      );
      await act('approve', await asAdmin()).expect(200);
      expect(prisma.tx.invoice.aggregate).not.toHaveBeenCalled();
    });

    it('reject: an Admin moves SUBMITTED -> REJECTED with a trimmed reason (200)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({ status: 'SUBMITTED' }),
      );
      await act('reject', await asAdmin(), {
        reason: '  Wrong price  ',
      }).expect(200);
      expect(prisma.tx.invoice.updateMany.mock.calls[0][0]).toMatchObject({
        data: { status: 'REJECTED', rejectReason: 'Wrong price' },
      });
      expect(prisma.tx.notification.createMany.mock.calls[0][0]).toMatchObject({
        data: [
          { userId: USER_ID, type: 'REJECTED', message: expect.any(String) },
        ],
      });
    });

    it.each([
      ['no body', undefined],
      ['an empty reason', { reason: '' }],
      ['a blank reason', { reason: '   ' }],
      ['an unknown field', { reason: 'x', status: 'APPROVED' }],
    ])('reject: refuses %s (400)', async (_name, body) => {
      await act('reject', await asAdmin(), body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each(['approve', 'reject'] as const)(
      '%s: a User is refused (403) before anything is read',
      async (action) => {
        await act(action, await asUser(), { reason: 'x' }).expect(403);
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it.each(['DRAFT', 'REJECTED', 'APPROVED'])(
      'approve and reject: refuse a %s invoice (409)',
      async (status) => {
        prisma.tx.invoice.findUnique.mockResolvedValue(
          changeableRow({ status }),
        );
        await act('approve', await asAdmin()).expect(409);
        await act('reject', await asAdmin(), { reason: 'x' }).expect(409);
        expect(prisma.tx.invoice.updateMany).not.toHaveBeenCalled();
      },
    );

    it('answers 409 when someone else moved the invoice first (two clicks at once)', async () => {
      prisma.tx.invoice.findUnique.mockResolvedValue(
        changeableRow({ status: 'SUBMITTED' }),
      );
      prisma.tx.invoice.updateMany.mockResolvedValueOnce({ count: 0 });
      await act('approve', await asAdmin()).expect(409);
      expect(prisma.tx.notification.createMany).not.toHaveBeenCalled();
    });

    it.each(['submit', 'approve', 'reject'] as const)(
      '%s: answers 404 for an invoice that does not exist',
      async (action) => {
        await act(action, await asAdmin(), { reason: 'x' }).expect(404);
      },
    );

    it.each(['submit', 'approve', 'reject'] as const)(
      '%s: answers 400, not a database error, for an id that is not a UUID',
      async (action) => {
        await request(app.getHttpServer())
          .put(`/invoice/not-a-uuid/${action}`)
          .set('Authorization', await asAdmin())
          .send({ reason: 'x' })
          .expect(400);
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );
  });

  describe('Swagger', () => {
    it('documents the routes and the response shapes', () => {
      const doc = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().addBearerAuth().build(),
      );
      expect(Object.keys(doc.paths)).toEqual(
        expect.arrayContaining([
          '/invoice',
          '/invoice/{id}',
          '/invoice/{id}/submit',
          '/invoice/{id}/approve',
          '/invoice/{id}/reject',
        ]),
      );
      expect(doc.paths['/invoice/{id}/submit']).toHaveProperty('put');
      expect(doc.paths['/invoice/{id}/approve']).toHaveProperty('put');
      expect(doc.paths['/invoice/{id}/reject']).toHaveProperty('put');
      expect(doc.paths['/invoice']).toHaveProperty('post');
      expect(doc.paths['/invoice']).toHaveProperty('get');
      expect(doc.paths['/invoice/{id}']).toHaveProperty('get');
      expect(doc.paths['/invoice/{id}']).toHaveProperty('put');
      expect(doc.paths['/invoice/{id}']).toHaveProperty('delete');
      expect(Object.keys(doc.components?.schemas ?? {})).toEqual(
        expect.arrayContaining([
          'CreateInvoiceDto',
          'UpdateInvoiceDto',
          'InvoiceItemDto',
          'InvoiceResponse',
          'InvoiceListResponse',
        ]),
      );
    });
  });
});
