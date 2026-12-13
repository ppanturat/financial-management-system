import { createRequire } from 'node:module';
import { INestApplication } from '@nestjs/common';
import { SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import {
  createSwaggerDocument,
  SWAGGER_OPTIONS,
} from './../src/docs/swagger.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Guards the API docs at /docs: every route is explained, and the error answers a reader needs are listed.
// A new route without a summary or its 401 fails here, so the docs cannot silently fall behind.
describe('Swagger docs (e2e)', () => {
  let app: INestApplication<App>;
  let doc: OpenAPIObject;

  // Routes that need no login (api.md). The LINE webhook is hidden from the docs on purpose.
  const PUBLIC = new Set([
    'POST /auth/login',
    'POST /auth/refresh',
    'GET /health',
  ]);
  const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

  const operations = () =>
    Object.entries(doc.paths).flatMap(([path, item]) =>
      METHODS.flatMap((m) => {
        const op = item?.[m];
        return op ? [{ key: `${m.toUpperCase()} ${path}`, path, op }] : [];
      }),
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    app = moduleRef.createNestApplication();
    // Same order as main.ts: build the document and mount /docs, then start.
    doc = createSwaggerDocument(app);
    SwaggerModule.setup('docs', app, doc, SWAGGER_OPTIONS);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('documents every route', () => {
    expect(operations().length).toBeGreaterThanOrEqual(44);
  });

  it('gives every route a summary and a description', () => {
    const missing = operations()
      .filter(({ op }) => !op.summary || !op.description)
      .map(({ key }) => key);
    expect(missing).toEqual([]);
  });

  it('lists 401 on every route that needs a login', () => {
    const missing = operations()
      .filter(({ key, op }) => !PUBLIC.has(key) && !op.responses?.['401'])
      .map(({ key }) => key);
    expect(missing).toEqual([]);
  });

  it('lists 403 on every Admin-only route', () => {
    const adminOnly = operations().filter(
      ({ path, key }) =>
        path.startsWith('/users') ||
        path.startsWith('/activity-logs') ||
        /\/(approve|reject)$/.test(path) ||
        key === 'PATCH /settings/company' ||
        key === 'POST /settings/company/logo',
    );
    expect(adminOnly.length).toBeGreaterThan(10);
    const missing = adminOnly
      .filter(({ op }) => !op.responses?.['403'])
      .map(({ key }) => key);
    expect(missing).toEqual([]);
  });

  it('lists 404 on every route with an :id', () => {
    const missing = operations()
      .filter(({ path }) => path.includes('{id}'))
      .filter(({ op }) => !op.responses?.['404'])
      .map(({ key }) => key);
    expect(missing).toEqual([]);
  });

  it('lists 400 on every route that takes a body', () => {
    const missing = operations()
      .filter(({ op }) => op.requestBody)
      .filter(({ op }) => !op.responses?.['400'])
      .map(({ key }) => key);
    expect(missing).toEqual([]);
  });

  it('shows the error body { statusCode, message, error } on every error answer', () => {
    expect(doc.components?.schemas).toHaveProperty('ErrorResponse');
    const missing = operations().flatMap(({ key, op }) =>
      Object.entries(op.responses ?? {})
        .filter(([code, r]) => Number(code) >= 400 && r && !('$ref' in r))
        .filter(
          ([, r]) => !(r && 'content' in r && r.content?.['application/json']),
        )
        .map(([code]) => `${key} ${code}`),
    );
    expect(missing).toEqual([]);
  });

  it('lists the error answers a reader needs on auth, from-quotation and GET by id', () => {
    const responses = (key: string) =>
      Object.keys(operations().find((o) => o.key === key)?.op.responses ?? {});
    expect(responses('POST /auth/login')).toContain('401');
    expect(responses('POST /auth/login')).toContain('403');
    expect(responses('POST /auth/refresh')).toContain('401');
    expect(responses('POST /auth/logout')).toContain('204');
    for (const docPath of ['quotation', 'invoice', 'receipt']) {
      // A User asking for another user's document gets 403, not 404 (api.md).
      expect(responses(`GET /${docPath}/{id}`)).toContain('403');
    }
    expect(responses('POST /invoice/from-quotation/{quotationId}')).toEqual(
      expect.arrayContaining(['403', '404', '409']),
    );
  });

  it('describes every tag and uses only described tags', () => {
    const described = new Set(
      (doc.tags ?? []).filter((t) => t.description).map((t) => t.name),
    );
    const used = new Set(operations().flatMap(({ op }) => op.tags ?? []));
    expect([...used].filter((t) => !described.has(t))).toEqual([]);
  });

  it('explains how to log in, and offers the bearer token', () => {
    expect(doc.info.description).toContain('POST /auth/login');
    expect(doc.components?.securitySchemes).toHaveProperty('bearer');
  });

  it('describes the print template in the company settings answer (D24)', () => {
    const schemas = doc.components?.schemas ?? {};
    expect(schemas).toHaveProperty('TemplateConfigResponse');
    expect(schemas).toHaveProperty('TemplateConfigDto');
  });

  it('serves the Swagger page and the JSON', async () => {
    await request(app.getHttpServer()).get('/docs').expect(200);
    const res = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    expect(res.body.info.title).toBe('Financial Management System API');
  });

  it('loads the Swagger UI from the CDN at the installed version (Vercel has no static files)', async () => {
    const installed = (
      createRequire(import.meta.url)('swagger-ui-dist/package.json') as {
        version: string;
      }
    ).version;
    const cdn = `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${installed}`;
    const res = await request(app.getHttpServer()).get('/docs').expect(200);
    expect(res.text).toContain(`${cdn}/swagger-ui.min.css`);
    expect(res.text).toContain(`${cdn}/swagger-ui-bundle.js`);
    expect(res.text).toContain(`${cdn}/swagger-ui-standalone-preset.js`);
    expect(res.text).toContain('swagger-ui-init.js');
    await request(app.getHttpServer())
      .get('/docs/swagger-ui-init.js')
      .expect(200);
  });
});
