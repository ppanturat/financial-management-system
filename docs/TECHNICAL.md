# Technical documentation

How the Financial Management System (FMS) works, for a new developer or our advisor. Read it from top to bottom: each section builds on the one before.

This document explains how the parts fit together and why. It does not repeat the details kept elsewhere:
- Every route and error code: [api.md](api.md), or try them on the live [Swagger page](https://fms-backend-bbtea.vercel.app/docs).
- Every table and column: [schema.md](schema.md).
- What the PDFs show: [templates.md](templates.md).
- Why something was decided: [DECISIONS.md](DECISIONS.md) (IDs like [D12](DECISIONS.md#d12)).
- Pictures of what is described here: [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. Overview

FMS is a web app for three kinds of business documents:
- A **quotation** offers a price to a customer.
- An **invoice** asks the customer to pay. It can be made from an approved quotation.
- A **receipt** confirms a payment. It is always made from an approved invoice.

There are two roles:
- A **User** creates their own documents, edits them while they are not yet approved, and submits them for approval. A User sees only their own documents.
- An **Admin** sees every document and approves or rejects submitted ones. An Admin also manages users, the company profile and the print template, and reads the activity log.

When a document is submitted, approved or rejected, the people involved get a notification in the app, by LINE and by email. Lists update by themselves without a page reload. Every document can be printed as an A4 PDF.

Live sites:

| What | URL |
| --- | --- |
| App | https://fms-frontend-bbtea.vercel.app |
| API docs (Swagger) | https://fms-backend-bbtea.vercel.app/docs |
| Storybook (screens and PDFs on mock data) | https://fms-storybook.vercel.app |

## 2. Architecture

The system has a frontend, a backend and a database, plus a few outside services. See the [system diagram](ARCHITECTURE.md#1-system).

| Part | Technology | Job |
| --- | --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 | The screens and the PDFs. Runs mostly in the browser. |
| Backend | NestJS 12, TypeScript | The API (the set of URLs the frontend calls). All business rules and all database access. |
| Database | PostgreSQL on Supabase (Singapore), through Prisma 7 | Stores everything. |
| File storage | Supabase Storage, bucket `company-assets` | The company logo. |
| Live updates | Supabase Realtime | Tells open browsers that a document changed. |
| Email | nodemailer over Gmail SMTP | Notification emails. |
| LINE | LINE Messaging API | Notification messages to a user's LINE app. |

**Prisma** is the library the backend uses to read and write the database with typed TypeScript calls instead of hand-written SQL. It talks to Postgres through the `pg` driver (the `PrismaPg` adapter). There are two connection strings:
- `DATABASE_URL` goes through Supabase's connection pooler (port 6543). The app uses it. A pooler shares a few database connections among many short-lived server functions.
- `DIRECT_URL` connects straight to the database. Only migrations and seeds use it.

### One site for the browser

The browser only ever talks to the frontend's own address. The frontend forwards every request to `/api/*` to the backend: `/api/quotation` becomes `<backend>/quotation`. This forwarding is a Next.js **rewrite** (`frontend/next.config.ts`).

Because of this, the browser sees one site ([D12](DECISIONS.md#d12)):
- The login cookie is **first-party** (set by the site you are on), so browsers do not block it.
- There is no **CORS** setup. CORS is the browser rule that blocks calls to another site unless that site allows them. The backend enables CORS only for local development.

The one exception is the LINE webhook: LINE's servers call `<backend>/line/webhook` directly.

### Hosting

Everything runs on **Vercel**, as three projects built from the same repository ([D14](DECISIONS.md#d14), [D30](DECISIONS.md#d30)):

| Vercel project | Root folder | What it is |
| --- | --- | --- |
| fms-frontend | `frontend` | The Next.js app |
| fms-backend | `backend` | The NestJS API, run as a serverless function |
| fms-storybook | `frontend` | A static Storybook site |

A **serverless function** is code that Vercel starts on demand for each request and stops when idle, instead of a server that runs all the time. Both app projects run in the `sin1` region (Singapore), next to the database.

## 3. Backend modules

A NestJS app is split into **modules**, one per feature. Each module usually has:
- a **controller**, which maps URLs to methods,
- a **service**, which holds the rules and talks to the database,
- **DTOs** (data transfer objects), classes that describe and check a request body.

A global `ValidationPipe` checks every body against its DTO. With `whitelist` and `forbidNonWhitelisted`, any unknown field is a 400. That is also how a client-sent total is refused: the DTOs have no total fields.

| Module (`backend/src/`) | Responsibility |
| --- | --- |
| `auth` | Login, refresh, logout, current user. The global guards and the `@Public`, `@Roles` and `@CurrentUser` decorators. |
| `users` | Admin only: list, create and edit users. Deactivating a user, or changing their role or password, revokes all their refresh tokens. |
| `quotation` | Quotations: create, list, read, edit, delete, submit, approve, reject. |
| `invoice` | The same for invoices, plus "create from quotation" and the quotation cap. |
| `receipt` | The same for receipts, plus the invoice cap. |
| `settings` | Company profile, logo upload and the print template (`template_config`). |
| `notifications` | `notify()`, in-app notification rows, the email and LINE senders, the inbox API. |
| `line` | LINE account linking: link code, unlink, and the webhook. |
| `realtime` | Signs live-update tokens and sends broadcasts to Supabase Realtime. |
| `activity-logs` | Admin only: reads the activity log. |
| `dashboard` | Read-only summary figures for the dashboard page ([D28](DECISIONS.md#d28)). |
| `health` | `GET /health`, needs no login. |
| `prisma` | `PrismaService`, the shared database client. |
| `common` | Helpers shared by the three document modules (below). |
| `docs` | The Swagger setup served at `/docs`. |

The `common` folder holds the rules that all three document types share, so they are written once:

| Helper | What it does |
| --- | --- |
| `assertOwnerCanChange` | Edit and delete only by the owner, only in DRAFT or REJECTED. |
| `TRANSITIONS`, `conditionalTransition` | The allowed status changes, and the safe way to write them (section 6). |
| `runAfterCommit` | Starts work after the transaction without making the response wait (section 7). |
| `calcTotals` | Line totals, subtotal, VAT and total with exact decimals, rounded to 2 places. |
| `nextNumber` | The next document number from `document_counters`. |
| `bangkokToday` and friends | Business dates in the Asia/Bangkok time zone ([D16](DECISIONS.md#d16)). |

A request logger middleware writes one line per request: method, path, status, duration in ms and user id.

## 4. Frontend structure

| Folder (`frontend/`) | What is in it |
| --- | --- |
| `app/(app)/` | The pages behind login: dashboard, quotations, invoices, receipts, notifications, settings, and `admin/` (users, activity log). They share the app layout (sidebar and header). |
| `app/login/` | The login page. |
| `app/<doc>/[id]/print/` | Full-screen PDF pages for a quotation, invoice or receipt, outside the app layout. |
| `components/` | Screens and shared parts, most with a `*.stories.tsx` next to them. `components/pdf/` has the three PDFs. |
| `lib/api.ts` | The only place that calls the backend (section 5). |
| `lib/<feature>-api.ts` | Typed functions per feature, e.g. `quotation-api.ts`. They call `api()`. |
| `lib/realtime.ts`, `lib/use-realtime.ts` | The live-update connection and the hook screens use (section 7). |
| `.storybook/` | Storybook setup and a mock API, so stories never call the real backend. |

**Storybook** is a gallery that shows each screen and component on its own, with mock data you can change in the browser. It is for development and review only and is not part of the app build ([D30](DECISIONS.md#d30)).

## 5. Login and roles

Every request must prove who is calling. FMS uses two tokens ([D12](DECISIONS.md#d12)):

| | Access token | Refresh token |
| --- | --- | --- |
| What | A **JWT** (JSON Web Token: a signed string the backend can check without the database) holding `{ sub: userId, role }`, signed with HS256 | 32 random bytes |
| Lifetime | 15 minutes | 7 days |
| Where the browser keeps it | In memory only (a JavaScript variable), never in localStorage | In an httpOnly cookie (JavaScript cannot read it), `Secure`, `SameSite=Lax`, path `/api/auth` |
| Where the backend keeps it | Nowhere | Only its SHA-256 hash, in `refresh_tokens` |
| Sent with | Every API call, as `Authorization: Bearer <token>` | Only calls under `/api/auth` (the cookie path) |

Keeping the access token in memory means a script injected into the page cannot steal a long-lived token from storage. The cost is that a page reload forgets it, so the app gets a new one from the refresh cookie.

### The flow

See the [login and refresh sequence diagram](ARCHITECTURE.md#3-login-and-token-refresh).

1. **Login.** `POST /auth/login` checks the password with bcrypt (a deliberately slow hash, so stolen hashes are hard to crack).
   - Wrong email or password: 401. An unknown email still runs a bcrypt check, so both cases take the same time.
   - Deactivated user: 403 "Account disabled".
   - Success: the backend saves a new refresh token, writes a `LOGIN` activity log row, returns `{ accessToken, user }` and sets the cookie.
2. **Calls.** The frontend's `api()` adds the access token to every request.
3. **Expiry.** After 15 minutes the backend answers 401. `api()` then calls `POST /auth/refresh` once and retries the request with the new token. If several calls get 401 at the same time, they share one refresh.
4. **Rotation.** Each refresh revokes the old refresh token and sets a new one. A used token never works again, so a stolen copy is only good until the real user next refreshes. If two refreshes race with the same token, only one wins.
5. **Page load.** `AuthProvider` calls `/auth/refresh` first. If the cookie is valid, the user is logged in again without typing anything.
6. **Logged out.** If the refresh answers 401 or 403, `api()` clears the token and sends the user to `/login`. If the server cannot be reached, the user stays on the page with an error and a retry button.
7. **Logout.** `POST /auth/logout` revokes the refresh token and clears the cookie.

### Who may do what

Two global **guards** run before every route. A guard is a NestJS check that can stop a request before it reaches the controller.
- `JwtAuthGuard` requires a valid access token on every route, unless the route is marked `@Public()` (login, refresh, health, the LINE webhook). It does not read the database, to keep requests fast. So a deactivated user keeps access until their access token expires, at most 15 minutes.
- `RolesGuard` allows `@Roles('ADMIN')` routes to admins only (403 otherwise).

Ownership is checked in the services, not the guards. A User asking for someone else's document gets 403. An Admin can read everything, but cannot edit or delete another user's document either (`assertOwnerCanChange`).

On the frontend, `<RequireAuth>` wraps pages that need a login, and admin-only pages also check the role. These checks only decide what to show. The backend enforces the rules.

## 6. Document lifecycle

### From quotation to receipt

| Document | Made from | Main rule |
| --- | --- | --- |
| Quotation | Nothing | Items with quantity and unit price. The form suggests 30 days of validity and 7% VAT, and both can be changed on each quotation. |
| Invoice | Nothing, or an APPROVED quotation | From a quotation: either a full copy of its customer and items, or one line for a percentage (deposit, milestone). The invoices of one quotation that are not REJECTED must not add up to more than the quotation's subtotal ([D22](DECISIONS.md#d22)). An invoice made from a quotation belongs to the quotation's owner, even when an Admin creates it. |
| Receipt | An APPROVED invoice | One invoice can have several receipts. Receipts that are not REJECTED must not add up to more than the invoice total ([D9](DECISIONS.md#d9)). The receipt belongs to the invoice's owner, even when an Admin records it ([D25](DECISIONS.md#d25)). |

Both caps are checked safely when two requests arrive at once. Inside the transaction, the backend first locks the parent row (`SELECT ... FOR UPDATE`, which makes any other transaction wait for that row), then adds up the amounts again ([D15](DECISIONS.md#d15)). A **transaction** is a group of database writes that either all succeed or all roll back.

### Status

Every document has one status. See the [state diagram](ARCHITECTURE.md#4-document-status).

| Status | Meaning | Owner can edit or delete | Next step |
| --- | --- | --- | --- |
| DRAFT | Being written | Yes | Owner submits |
| SUBMITTED | Waiting for an Admin | No | Admin approves or rejects |
| APPROVED | Final and locked | No, nobody can | None |
| REJECTED | Sent back with a reason | Yes | Owner fixes and submits again |

The allowed moves live in one table, `TRANSITIONS` in `common/approval.ts` ([D7](DECISIONS.md#d7)):
- SUBMIT: from DRAFT or REJECTED to SUBMITTED.
- APPROVE: from SUBMITTED to APPROVED.
- REJECT: from SUBMITTED to REJECTED. A reason is required.

A move from the wrong status is a 409 (conflict). The write itself is conditional: "update this row only if its status is still SUBMITTED". If two Admins click Approve at the same moment, the first one wins and the second one gets 409. An Admin may approve their own document ([D8](DECISIONS.md#d8)).

### What every write does

Each create, edit, delete, submit, approve and reject runs in **one transaction** that also:
- writes an `activity_logs` row naming who did it,
- on create, takes the next document number, e.g. `INV-20261214-0003`, from `document_counters` (one counter per type and Bangkok day). Two documents created at the same moment never get the same number, and a rolled-back create does not leave a gap ([D4](DECISIONS.md#d4)),
- on submit, approve and reject, writes the in-app notifications (section 7),
- on approve, saves the **template snapshot** (below).

**Totals** are calculated only in the backend (`calcTotals`), with exact decimals, never floating point. Prices exclude VAT. Each line total, the subtotal, the VAT and the total are rounded to 2 places. A line may cost 0, but the subtotal must be above 0 ([D27](DECISIONS.md#d27)).

### Template snapshot

An Admin can change the print template (colour, titles, which sections show) on the Print template page ([D24](DECISIONS.md#d24)). It is stored as one JSON object, `company_settings.template_config`.

An approved document must not change its look later. So approve copies the current template into the document's `template_snapshot` column, in the same transaction as the status change ([D29](DECISIONS.md#d29)). The PDF uses the snapshot if there is one, otherwise the current template. Documents that are not approved therefore always show the latest template.

The backend checks the template on every save, so a bad value never reaches the database:
- Colour must contrast with white text at 4.5:1 or better, titles are at most 30 characters and the terms at most 500.
- Titles and terms accept Latin text only. Thai, emoji and the baht sign are a 400, because the PDF font would print them as empty boxes ([D26](DECISIONS.md#d26)). The editor shows a warning and does not call the server.
- `null` is a 400 for the colour, the show toggles and the titles. Only `terms` may be `null` (meaning no terms).
- A `PATCH` sends only the fields that change. The backend locks the settings row (`SELECT ... FOR UPDATE`), merges them into the saved template and writes the result in one transaction, so two admins saving at once cannot overwrite each other's change.

## 7. Notifications and live updates

FMS tells people about changes in two separate ways:
- **Notifications** tell a person that something needs their attention.
- **Live updates** keep the lists on screen current.

### Notifications

| Event | Who is told |
| --- | --- |
| Submitted | Every active Admin |
| Approved or rejected | The document's owner |

Each notification goes out on three channels: an in-app row (the bell and the Notifications page), a LINE message if the user has linked LINE, and an email.

The order matters ([D17](DECISIONS.md#d17), [D11](DECISIONS.md#d11)):
1. Inside the transaction, `notify(tx, event)` writes the in-app rows and reads everything the sends will need. If the transaction rolls back, no notification exists.
2. After the commit, `runAfterCommit` starts the email and the LINE send in parallel, each with a 5-second timeout. It hands them to `waitUntil` from `@vercel/functions`, which keeps the serverless function alive after the response has been sent. So the user does not wait for Gmail or LINE.
3. A failed or slow send is only logged. It never fails the request.

**Linking LINE** ([D13](DECISIONS.md#d13)): the user asks for a code on their profile page (`POST /line/link-code`, valid 10 minutes) and sends it as a message to our LINE Official Account. LINE calls our webhook with that message. The backend checks LINE's signature over the raw request body, finds the user by the code and saves their LINE user id. `DELETE /line/link` unlinks.

### Live updates

Live updates use **Supabase Realtime broadcast**: the backend publishes a small message to a named **topic**, and every browser subscribed to that topic receives it over a websocket (a connection that stays open) ([D18](DECISIONS.md#d18), [D10](DECISIONS.md#d10)).

1. After every document change (create, edit, delete and each status move), the backend sends `{ docType, id, status }` to two topics: `user:<ownerId>` and `admins`. The message has ids and a status only, no names or amounts.
2. Each browser opens one connection per tab. A User joins `user:<their id>`. An Admin also joins `admins`.
3. Topics are **private**. The browser first gets a 1-hour Supabase token from `GET /realtime/token`, which the backend signs. An **RLS** (row level security) policy on `realtime.messages` then lets each token receive only its own topic, plus `admins` for an Admin. Browsers cannot send.
4. When a message arrives, the screen does not trust its content. `useRealtime()` waits 300 ms (so a burst of messages causes one reload) and refetches through our API, which applies the normal permission checks. Lists, detail pages, the dashboard and the unread count all do this. They also refetch after a reconnect and when the tab becomes visible again, because missed broadcasts are not replayed.

## 8. PDF generation

PDFs are drawn **in the browser** with `@react-pdf/renderer`, which builds a PDF from React components. The server never creates a file.

1. The user opens `/quotation/<id>/print` (or `invoice`, `receipt`), or clicks Download PDF.
2. `loadPdfData` fetches the document and the company settings through `api()`, so the same permission rules apply as on screen.
3. `buildTemplate` picks the document's `templateSnapshot` if there is one, otherwise the company's current `template_config` (section 6).
4. `QuotationPdf`, `InvoicePdf` or `ReceiptPdf` draws an A4 page in the Poppins font. Documents that are not APPROVED get a light "DRAFT" watermark.

PDFs contain no Thai text for now, because the font set we use has Latin characters only ([D26](DECISIONS.md#d26)). The layouts are described in [templates.md](templates.md).

## 9. Data model

The tables, briefly. See [schema.md](schema.md) for every column and the [ER diagram](ARCHITECTURE.md#2-data-model) for how they connect.

| Table | Holds |
| --- | --- |
| `users` | Login, role, active flag, LINE link fields |
| `refresh_tokens` | Hashed refresh tokens, with expiry and revoked time |
| `quotations`, `invoices`, `receipts` | The documents: customer, amounts, status, who created, approved or rejected them, and `template_snapshot` |
| `document_items` | Line items of quotations and invoices (one table for both: each row points to one of them) |
| `notifications` | In-app notifications, with read time |
| `activity_logs` | Who did what to which document, and logins and user changes |
| `company_settings` | One row: company profile, bank details, print template. It also has default VAT and quote validity columns, which no screen uses yet |
| `document_counters` | The last number used per document type and day |

Rules that apply to the whole database:
- **RLS is on for every table, with no policies.** Supabase exposes tables to browsers by default, and RLS without policies blocks that completely. Only the backend reaches the data, through its direct database login. The one exception is the realtime policy in section 7.
- Timestamps are stored in UTC. Business dates (the day in a document number, default dates) use Asia/Bangkok time ([D16](DECISIONS.md#d16)).
- Money columns are `numeric(12,2)`.
- Schema changes are Prisma migrations in `backend/prisma/migrations/`.

## 10. API overview

The full contract is [api.md](api.md). The live, clickable version is the [Swagger page](https://fms-backend-bbtea.vercel.app/docs), generated from the code by `@nestjs/swagger`. The conventions:
- Document paths are singular: `/quotation`, `/invoice`, `/receipt`. Other paths keep their names from api.md (`/users`, `/notifications`, `/settings/company`) ([D21](DECISIONS.md#d21)).
- `POST` creates, `PUT /:id` edits, `DELETE /:id` deletes. `PUT /:id/submit`, `/approve` and `/reject` change the status.
- Lists take `?page=&pageSize=` and return `{ data, total, page, pageSize }`. Document lists also filter by status and search text.
- Errors use one shape: `{ statusCode, message, error }`. The common codes are 400 (invalid body), 401 (not logged in), 403 (wrong role or not the owner), 404 (not found) and 409 (wrong status or a cap exceeded).
- Amounts are sent and returned as strings, such as `"1250.00"`, so no precision is lost. Dates are `YYYY-MM-DD`, and the screens show them as DD/MM/YYYY.

## 11. Testing

| What | Tool | Where | Database |
| --- | --- | --- | --- |
| Backend unit tests | Vitest | `backend/src/**/*.spec.ts` | Mocked |
| Backend end-to-end tests | Vitest and Supertest (sends real HTTP requests to the Nest app) | `backend/test/*.e2e-spec.ts` | A fake Prisma client in memory (`test/fake-prisma.ts`), so no real database |
| Frontend tests | Vitest and Testing Library (renders components and clicks them like a user) | `frontend/**/*.spec.ts(x)` | None, `fetch` is mocked |
| Role check | Node script, 95 checks | `backend/scripts/role-check.mjs` (`npm run check:roles`) | The real API and database you point it at |
| Manual checks | A checklist | [LIVE-CHECKS.md](LIVE-CHECKS.md) | The live site |

`npm run test:report` runs lint and every automated test and writes [test-results/latest.md](test-results/latest.md), plus one line per run in `history.csv`. Storybook is the visual check: every screen and the three PDFs in each status.

### Performance

The spec asks for under 300 ms on standard API calls. Measured on 14 Dec 2026 on the live backend (Vercel, `sin1`) from a PC in Bangkok, so the times include the network. The backend was warmed with a few calls, then each route was called 10 times with an admin token ([PR #74](https://github.com/ppanturat/financial-management-system/pull/74)):

| Route | Median | p95 |
| --- | ---: | ---: |
| `GET /health` | 63 ms | 102 ms |
| `GET /quotation` | 74 ms | 91 ms |
| `GET /invoice` | 74 ms | 97 ms |
| `GET /receipt` | 70 ms | 88 ms |
| `GET /dashboard` | 71 ms | 143 ms |

With 10 calls, p95 is the slowest call. Every route is well under 300 ms. Two cases are slower, as expected, and no code was changed for the numbers:
- Cold start: the first call after the function has been idle starts a new instance. It took 2.7 s (`/health`).
- Login: about 0.45 s when warm (983 ms on the first login, then 452 and 443 ms), because the password check uses bcrypt with 12 rounds, which is slow on purpose so that guessing passwords is slow too.

`npm run test:report` runs lint and every automated test and writes [test-results/latest.md](test-results/latest.md), plus one line per run in `history.csv`. The latest numbers are always in [test-results/latest.md](test-results/latest.md). Storybook is the visual check: every screen and the three PDFs in each status.

## 12. CI and deploy

**CI** (continuous integration) is the automatic check on every change: `.github/workflows/ci.yml`, run by GitHub Actions on each pull request into `main` and each push to `main`. It runs the frontend and the backend side by side, each with:
1. `npm ci` (clean install)
2. `npm run lint`
3. `npm run build`
4. `npm test`
5. Backend only: `npm run test:e2e`.
6. A Docker build of that app's image (`backend/Dockerfile` or `frontend/Dockerfile`), from the committed lock file.

CI uses dummy secrets only. A pull request should not be merged until CI is green.

**Deploy:**
- Merging into `main` makes Vercel build and deploy all three projects. Every other branch is skipped by an Ignored Build Step, added after we hit Vercel's limit of 100 deployments a day ([D14](DECISIONS.md#d14)).
- Environment variables are set in each Vercel project. Changing one needs a redeploy.
- Migrations are **not** run on deploy. After merging a migration, someone runs `npm run db:migrate` from `backend/`.
- On Vercel, the Swagger page loads its scripts and styles from a CDN, because the function bundle does not include them.
- A `Dockerfile` for each app and `docker-compose.yml` run both apps in containers, against the same Supabase database. An opt-in `migrate` service (`docker compose run --rm migrate`) applies the migrations and seeds the first admin, so Docker alone is enough. Setup steps: [README](../README.md#run-with-docker).

## 13. Key decisions

The decisions that shape the code most. The full list, with reasons, is in [DECISIONS.md](DECISIONS.md).

| ID | Decision |
| --- | --- |
| [D4](DECISIONS.md#d4) | One `document_items` table. Numbers from `document_counters` inside the transaction. |
| [D7](DECISIONS.md#d7) | DRAFT and REJECTED can be edited, deleted and submitted. APPROVED is locked. |
| [D9](DECISIONS.md#d9), [D15](DECISIONS.md#d15) | Several receipts per invoice, capped at the invoice total, checked under a row lock. |
| [D11](DECISIONS.md#d11), [D17](DECISIONS.md#d17) | Notification sends run after commit, never fail the request, and do not delay the response. |
| [D12](DECISIONS.md#d12) | Access token in memory, refresh token in an httpOnly cookie, one site through `/api`. |
| [D13](DECISIONS.md#d13) | LINE linking with a one-time code and the webhook. |
| [D14](DECISIONS.md#d14) | Vercel in `sin1`, only `main` deploys. |
| [D16](DECISIONS.md#d16) | UTC storage, Bangkok business dates. |
| [D18](DECISIONS.md#d18) | Private realtime topics, ids and status only. |
| [D21](DECISIONS.md#d21) | Singular document paths, `PUT` for edit and status changes. |
| [D22](DECISIONS.md#d22) | Many invoices per quotation, capped at the quotation subtotal. |
| [D25](DECISIONS.md#d25) | A receipt belongs to the invoice owner. |
| [D26](DECISIONS.md#d26) | Poppins in PDFs, no Thai text for now. |
| [D29](DECISIONS.md#d29) | Approved documents keep their template snapshot. |
| [D30](DECISIONS.md#d30) | Storybook for development, deployed as a third project. |

## 14. Glossary

| Term | Meaning |
| --- | --- |
| Access token | Short-lived (15 min) proof of login sent with each API call. |
| Broadcast | A Supabase Realtime message sent to every subscriber of a topic. |
| CORS | Browser rule that blocks calls to another site unless it allows them. Not needed here. |
| DTO | A class that describes and validates a request body. |
| Guard | A NestJS check that runs before a route and can refuse the request. |
| JWT | A signed token that can be checked without the database. |
| Migration | A versioned SQL change to the database schema. |
| Pooler | A service that shares a few database connections among many short-lived functions. |
| Prisma | The typed database library the backend uses. |
| Refresh token | Long-lived (7 days) secret in a cookie, used only to get a new access token. |
| Rewrite | The Next.js rule that forwards `/api/*` to the backend. |
| RLS | Row level security: Postgres rules that decide which rows a database login may see. |
| Serverless function | Code started on demand per request, as Vercel runs the backend. |
| Template snapshot | The copy of the print template saved on a document when it is approved. |
| Transaction | Database writes that all succeed or all roll back together. |
| `waitUntil` | Vercel helper that keeps a function running after the response is sent. |
