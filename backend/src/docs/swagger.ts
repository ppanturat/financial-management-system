import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  getSchemaPath,
  SwaggerModule,
  type OpenAPIObject,
  type SwaggerCustomOptions,
} from '@nestjs/swagger';
import { ErrorResponse } from './error.response.js';

// What a reader of /docs needs before trying a route. Keep it in step with docs/api.md.
const DESCRIPTION = `
REST API of the Financial Management System: quotations, invoices and receipts with approvals,
notifications, roles and A4 PDF printing. The contract in detail is \`docs/api.md\`.

## How to try it
1. Open **POST /auth/login**, press *Try it out* and send \`{ "email": "...", "password": "..." }\`.
   With the sample data (\`npm run db:seed:sample\`): \`somying@sample.example\` (Admin) or
   \`somchai@sample.example\` (User), password \`Sample-Pass-123\`.
2. Copy \`accessToken\` from the answer, press **Authorize** (top right) and paste it.
   It is valid for 15 minutes; log in again when you get 401.
3. Every route except login, refresh, health and the LINE webhook needs that token.

## Roles
- **USER** sees and edits only their own documents.
- **ADMIN** sees everything, approves or rejects, manages users and the company profile, and reads the activity log.
- An Admin who is not the owner cannot edit or delete someone else's document (403).

## Document life cycle
\`DRAFT -> SUBMITTED -> APPROVED | REJECTED\`
- The owner edits or deletes only DRAFT or REJECTED documents. Submit works from DRAFT or REJECTED.
- Only an Admin approves or rejects, only SUBMITTED documents, and a rejection needs a reason.
- APPROVED documents are locked: nobody edits or deletes them.
- An invoice is made directly or from an APPROVED quotation (one quotation can have many invoices, and the invoices that
  are not REJECTED may not add up to more than its subtotal). A receipt is made only on an APPROVED invoice, and the
  receipts that are not REJECTED may not add up to more than the invoice total.

## Conventions
- JSON only. Money is a string with 2 decimals (\`"1070.00"\`), dates are \`YYYY-MM-DD\`, currency is THB.
- Totals and VAT are calculated by the backend. A body with a total in it is refused (400), so a client total is never used.
- Lists take \`page\`, \`pageSize\` and \`search\`, and answer \`{ data, total, page, pageSize }\`.
- Errors answer \`{ statusCode, message, error }\`; \`message\` is a text or a list of texts.
- **401** not logged in or token expired. **403** wrong role or not the owner. **404** not found.
  **409** the document is in the wrong status for this action, or a limit would be broken.
`.trim();

const TAGS: [string, string][] = [
  ['auth', 'Log in, refresh the token, log out, who am I'],
  ['quotation', 'Quotations: create, edit, submit, approve or reject'],
  [
    'invoice',
    'Invoices: direct, or from an approved quotation (a share of it)',
  ],
  ['receipt', 'Receipts: payments on an approved invoice'],
  [
    'dashboard',
    'Numbers for the home page: counts, this month, unpaid balance',
  ],
  ['notifications', 'In-app notifications of the signed-in user'],
  [
    'settings',
    'Company profile, logo and print template (Admin changes, everyone reads)',
  ],
  ['users', 'User management (Admin only)'],
  ['activity-logs', 'Who did what and when (Admin only)'],
  ['line', 'Link a LINE account for LINE notifications'],
  ['realtime', 'Token for live updates'],
  ['health', 'Is the app running'],
];

export function buildSwaggerConfig() {
  const builder = new DocumentBuilder()
    .setTitle('Financial Management System API')
    .setDescription(DESCRIPTION)
    .setVersion('1.0')
    .addBearerAuth();
  for (const [name, description] of TAGS) builder.addTag(name, description);
  return builder.build();
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

/**
 * Builds the OpenAPI document for /docs. Every 4xx and 5xx response that has no body schema
 * gets the shared ErrorResponse (`{ statusCode, message, error }`), so the controllers only
 * name the status codes and their meaning.
 */
export function createSwaggerDocument(app: INestApplication): OpenAPIObject {
  const doc = SwaggerModule.createDocument(app, buildSwaggerConfig(), {
    extraModels: [ErrorResponse],
  });
  const errorBody = {
    'application/json': { schema: { $ref: getSchemaPath(ErrorResponse) } },
  };
  for (const item of Object.values(doc.paths)) {
    for (const method of METHODS) {
      for (const [code, response] of Object.entries(
        item[method]?.responses ?? {},
      )) {
        if (Number(code) >= 400 && response && 'description' in response) {
          response.content ??= errorBody;
        }
      }
    }
  }
  return doc;
}

// Vercel's function bundle does not include swagger-ui-dist's static files, so /docs/swagger-ui-bundle.js
// and /docs/swagger-ui.css 404 there and the page is blank. Load them from a CDN instead.
// Nest still serves swagger-ui-init.js, which starts the UI on window.onload, after these scripts.
// Pinned to the installed swagger-ui-dist (comes with @nestjs/swagger) so the UI matches the init script;
// swagger.e2e-spec.ts fails when they drift apart.
export const SWAGGER_UI_VERSION = '5.35.0';
const SWAGGER_UI_CDN = `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${SWAGGER_UI_VERSION}`;

export const SWAGGER_OPTIONS: SwaggerCustomOptions = {
  customSiteTitle: 'FMS API docs',
  customCssUrl: `${SWAGGER_UI_CDN}/swagger-ui.min.css`,
  customJs: [
    `${SWAGGER_UI_CDN}/swagger-ui-bundle.js`,
    `${SWAGGER_UI_CDN}/swagger-ui-standalone-preset.js`,
  ],
  swaggerOptions: {
    // The token survives a page reload, so you do not paste it again.
    persistAuthorization: true,
    docExpansion: 'none',
    displayRequestDuration: true,
    tryItOutEnabled: true,
  },
};
