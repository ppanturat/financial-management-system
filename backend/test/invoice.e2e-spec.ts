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
    },
    activityLog: { create: vi.fn(async (_args?: unknown) => undefined) },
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

  describe('Swagger', () => {
    it('documents the three routes and the response shapes', () => {
      const doc = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().addBearerAuth().build(),
      );
      expect(Object.keys(doc.paths)).toEqual(
        expect.arrayContaining(['/invoice', '/invoice/{id}']),
      );
      expect(doc.paths['/invoice']).toHaveProperty('post');
      expect(doc.paths['/invoice']).toHaveProperty('get');
      expect(doc.paths['/invoice/{id}']).toHaveProperty('get');
      expect(Object.keys(doc.components?.schemas ?? {})).toEqual(
        expect.arrayContaining([
          'CreateInvoiceDto',
          'InvoiceItemDto',
          'InvoiceResponse',
          'InvoiceListResponse',
        ]),
      );
    });
  });
});
