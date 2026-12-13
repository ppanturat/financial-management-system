import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ADMIN_ID, USER_ID } from './invoice-fixtures.js';

const SECRET = 'test-secret';

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const png = (size = 64) =>
  Buffer.concat([Buffer.from(PNG_HEAD), Buffer.alloc(size - PNG_HEAD.length)]);

const settingsRow = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  companyName: 'ABC Co., Ltd.',
  address: '123 Road, Bangkok',
  phone: '02-123-4567',
  email: 'hello@abc.example',
  taxId: '0105500000000',
  logoUrl: '',
  headerText: null,
  footerText: null,
  bankName: 'Example Bank',
  bankAccountName: 'ABC Co., Ltd.',
  bankAccountNo: '123-4-56789-0',
  swiftCode: 'EXAMTHBK',
  financeEmail: 'finance@abc.example',
  defaultVatRate: new Prisma.Decimal('7'),
  defaultQuoteValidDays: 30,
  templateConfig: {},
  createdAt: new Date('2026-12-10T00:00:00.000Z'),
  updatedAt: new Date('2026-12-11T10:00:00.000Z'),
  ...overrides,
});

/** Stands in for the database: records calls, returns canned rows. */
function createStubPrisma() {
  const stub = {
    // The merge runs in one transaction with the row locked (SELECT ... FOR UPDATE).
    $queryRaw: vi.fn(async (..._args: unknown[]) => [{ id: 1 }] as unknown[]),
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(stub)),
    companySettings: {
      findUnique: vi.fn(async (_args?: unknown) => settingsRow() as unknown),
      // Like the database: fields that were not sent keep their value, a rate comes back as a Decimal.
      update: vi.fn(async (args: { data: Record<string, unknown> }) => {
        const sent = Object.fromEntries(
          Object.entries(args.data).filter(([, value]) => value !== undefined),
        );
        if (typeof sent.defaultVatRate === 'string') {
          sent.defaultVatRate = new Prisma.Decimal(sent.defaultVatRate);
        }
        return settingsRow(sent);
      }),
    },
  };
  return stub;
}

describe('Company settings (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: ReturnType<typeof createStubPrisma>;
  const jwt = new JwtService({});
  const tokenFor = (id: string, role: 'USER' | 'ADMIN') =>
    jwt.signAsync({ sub: id, role }, { secret: SECRET, expiresIn: 300 });
  const asUser = async () => `Bearer ${await tokenFor(USER_ID, 'USER')}`;
  const asAdmin = async () => `Bearer ${await tokenFor(ADMIN_ID, 'ADMIN')}`;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    process.env.SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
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
    vi.unstubAllGlobals();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    await app.close();
  });

  describe('login', () => {
    it('is required on every settings route (401)', async () => {
      const server = app.getHttpServer();
      await request(server).get('/settings/company').expect(401);
      await request(server).patch('/settings/company').send({}).expect(401);
      await request(server)
        .post('/settings/company/logo')
        .attach('file', png(), { filename: 'logo.png', contentType: 'image/png' })
        .expect(401);
    });
  });

  describe('GET /settings/company', () => {
    it('is open to a User and returns the settings (200)', async () => {
      const res = await request(app.getHttpServer())
        .get('/settings/company')
        .set('Authorization', await asUser())
        .expect(200);
      expect(res.body).toMatchObject({
        companyName: 'ABC Co., Ltd.',
        logoUrl: '',
        headerText: null,
        defaultVatRate: '7.00',
        defaultQuoteValidDays: 30,
      });
      expect(res.body).not.toHaveProperty('id');
    });

    it('returns a complete templateConfig even when the stored one is empty (D24)', async () => {
      const res = await request(app.getHttpServer())
        .get('/settings/company')
        .set('Authorization', await asUser())
        .expect(200);
      expect(res.body.templateConfig).toEqual({
        accentColor: '#12352B',
        titles: { quotation: 'QUOTATION', invoice: 'INVOICE', receipt: 'RECEIPT' },
        showLogo: true,
        showBankDetails: true,
        showNotes: true,
        showSignatures: true,
        terms: null,
      });
    });
  });

  describe('PATCH /settings/company', () => {
    it('is admin only (403 for a User, database untouched)', async () => {
      await request(app.getHttpServer())
        .patch('/settings/company')
        .set('Authorization', await asUser())
        .send({ companyName: 'Hacked' })
        .expect(403);
      expect(prisma.companySettings.update).not.toHaveBeenCalled();
    });

    it('updates only the sent fields (200)', async () => {
      const res = await request(app.getHttpServer())
        .patch('/settings/company')
        .set('Authorization', await asAdmin())
        .send({ companyName: ' New name ', defaultVatRate: '10.00', footerText: '' })
        .expect(200);
      const args = prisma.companySettings.update.mock.calls[0][0];
      expect(args.data).toMatchObject({
        companyName: 'New name',
        defaultVatRate: '10.00',
        footerText: null,
      });
      expect(args.data.address).toBeUndefined();
      expect(res.body.companyName).toBe('New name');
    });

    describe('templateConfig (D24)', () => {
      it('merges a partial patch with the stored config and saves the whole object', async () => {
        prisma.companySettings.findUnique.mockResolvedValueOnce(
          settingsRow({ templateConfig: { accentColor: '#1A237E', terms: 'Old' } }),
        );
        const res = await request(app.getHttpServer())
          .patch('/settings/company')
          .set('Authorization', await asAdmin())
          .send({ templateConfig: { showLogo: false, titles: { invoice: 'TAX INVOICE' } } })
          .expect(200);
        const saved = prisma.companySettings.update.mock.calls[0][0].data.templateConfig;
        expect(saved).toMatchObject({
          accentColor: '#1A237E',
          showLogo: false,
          terms: 'Old',
          titles: { quotation: 'QUOTATION', invoice: 'TAX INVOICE', receipt: 'RECEIPT' },
        });
        expect(res.body.templateConfig.showLogo).toBe(false);
      });

      it('reads, merges and writes inside one transaction with the row locked', async () => {
        const order: string[] = [];
        prisma.$queryRaw.mockImplementationOnce(async () => {
          order.push('lock');
          return [{ id: 1 }];
        });
        prisma.companySettings.findUnique.mockImplementationOnce(async () => {
          order.push('read');
          return settingsRow();
        });
        prisma.companySettings.update.mockImplementationOnce(async () => {
          order.push('write');
          return settingsRow();
        });
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('Authorization', await asAdmin())
          .send({ templateConfig: { showNotes: false } })
          .expect(200);
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
        expect(order).toEqual(['lock', 'read', 'write']);
      });

      it('does not open a transaction when templateConfig is not sent', async () => {
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('Authorization', await asAdmin())
          .send({ phone: '02-000-0000' })
          .expect(200);
        expect(prisma.$transaction).not.toHaveBeenCalled();
      });

      it('answers 404 when the settings row is missing', async () => {
        prisma.$queryRaw.mockResolvedValueOnce([]);
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('Authorization', await asAdmin())
          .send({ templateConfig: { showNotes: false } })
          .expect(404);
      });

      it('does not touch templateConfig when it is not sent', async () => {
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('Authorization', await asAdmin())
          .send({ companyName: 'X' })
          .expect(200);
        expect(prisma.companySettings.update.mock.calls[0][0].data.templateConfig).toBeUndefined();
      });

      it('accepts accented Latin text, symbols and (c) in titles and terms', async () => {
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('Authorization', await asAdmin())
          .send({
            templateConfig: {
              titles: { invoice: 'Tax invoice / Facture' },
              terms: 'Pay within 15 days \u2013 \u00a9 ABC Co., Ltd. caf\u00e9\nLine 2 (THB 1,000.00) 50% #1 & more',
            },
          })
          .expect(200);
      });

      it('is admin only (403 for a User)', async () => {
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('Authorization', await asUser())
          .send({ templateConfig: { showLogo: false } })
          .expect(403);
      });

      it.each([
        ['a colour that is not #RRGGBB', { accentColor: 'green' }],
        ['a colour too light for white text', { accentColor: '#FFFF00' }],
        ['an empty title', { titles: { invoice: '' } }],
        ['a title over 30 characters', { titles: { receipt: 'x'.repeat(31) } }],
        ['terms over 500 characters', { terms: 'x'.repeat(501) }],
        ['a non-boolean toggle', { showLogo: 'yes' }],
        ['an unknown key', { fontSize: 12 }],
        ['an unknown title key', { titles: { statement: 'X' } }],
        ['null instead of an object', null],
        ['accentColor: null (only terms may be null)', { accentColor: null }],
        ['a toggle set to null', { showLogo: null }],
        ['titles: null', { titles: null }],
        ['a title set to null', { titles: { invoice: null } }],
        ['a Thai title (Poppins has no Thai glyphs, D26)', { titles: { invoice: 'ใบแจ้งหนี้' } }],
        ['Thai terms', { terms: 'ชำระภายใน 15 วัน' }],
        ['the baht sign (not in Poppins)', { terms: 'Total \u0e3f1,000' }],
        ['an emoji in the terms', { terms: 'Thank you \u{1F600}' }],
      ])('rejects %s (400)', async (_label, templateConfig) => {
        await request(app.getHttpServer())
          .patch('/settings/company')
          .set('Authorization', await asAdmin())
          .send({ templateConfig })
          .expect(400);
        expect(prisma.companySettings.update).not.toHaveBeenCalled();
      });
    });

    it.each([
      ['logoUrl (only the upload sets it)', { logoUrl: 'https://evil.example/x.png' }],
      ['an unknown field', { id: 2 }],
      ['a bad e-mail', { email: 'nope' }],
      ['a null required field', { address: null }],
      ['a VAT rate above 100', { defaultVatRate: '100.01' }],
    ])('rejects %s (400)', async (_label, body) => {
      const res = await request(app.getHttpServer())
        .patch('/settings/company')
        .set('Authorization', await asAdmin())
        .send(body)
        .expect(400);
      expect(res.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
      expect(prisma.companySettings.update).not.toHaveBeenCalled();
    });
  });

  describe('POST /settings/company/logo', () => {
    const attachPng = (req: request.Test, content: Buffer = png(), type = 'image/png') =>
      req.attach('file', content, { filename: 'logo.png', contentType: type });

    it('is admin only (403 for a User, nothing uploaded)', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await attachPng(
        request(app.getHttpServer())
          .post('/settings/company/logo')
          .set('Authorization', await asUser()),
      ).expect(403);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('answers 400 when no file is sent', async () => {
      await request(app.getHttpServer())
        .post('/settings/company/logo')
        .set('Authorization', await asAdmin())
        .expect(400);
    });

    it('answers 400 when the file is in the wrong field', async () => {
      await request(app.getHttpServer())
        .post('/settings/company/logo')
        .set('Authorization', await asAdmin())
        .attach('image', png(), { filename: 'logo.png', contentType: 'image/png' })
        .expect(400);
    });

    it('answers 400 for a text file labelled image/png (the bytes are checked)', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await attachPng(
        request(app.getHttpServer())
          .post('/settings/company/logo')
          .set('Authorization', await asAdmin()),
        Buffer.from('this is not an image'),
      ).expect(400);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('answers 413 above 2 MB', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await attachPng(
        request(app.getHttpServer())
          .post('/settings/company/logo')
          .set('Authorization', await asAdmin()),
        png(2 * 1024 * 1024 + 1024),
      ).expect(413);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(prisma.companySettings.update).not.toHaveBeenCalled();
    });

    it('accepts exactly 2 MB', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
      await attachPng(
        request(app.getHttpServer())
          .post('/settings/company/logo')
          .set('Authorization', await asAdmin()),
        png(2 * 1024 * 1024),
      ).expect(201);
    });

    it('stores the PNG and saves its public URL (201)', async () => {
      const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      const res = await attachPng(
        request(app.getHttpServer())
          .post('/settings/company/logo')
          .set('Authorization', await asAdmin()),
      ).expect(201);
      expect(res.body.logoUrl).toMatch(
        /^https:\/\/test\.supabase\.co\/storage\/v1\/object\/public\/company-assets\/logo\/[0-9a-f-]{36}\.png$/,
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(prisma.companySettings.update.mock.calls[0][0]).toEqual({
        where: { id: 1 },
        data: { logoUrl: res.body.logoUrl },
      });
    });

    it('answers 502 and saves nothing when Storage refuses', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 403 })));
      await attachPng(
        request(app.getHttpServer())
          .post('/settings/company/logo')
          .set('Authorization', await asAdmin()),
      ).expect(502);
      expect(prisma.companySettings.update).not.toHaveBeenCalled();
    });
  });
});
