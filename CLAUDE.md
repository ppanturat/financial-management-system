# Financial Management System (FMS)

Test project for our cooperative senior project. All required features must work online by 13 Dec 2026. 14 Dec is the buffer, 15 Dec is the hard deadline.
Web app for Quotations, Invoices and Receipts with approvals, notifications, roles and A4 PDF printing.

## Pending changes (read before working)
- D22 (proposed by B, waiting for A): one quotation may get many invoices, capped at the quotation subtotal. Details and A's to-do list are in docs/DECISIONS.md. Until A confirms, "One invoice per quotation" below still applies. When you write quotation code, do not assume a quotation has a single invoice (do not rely on `quotation.invoice`).
- D23 (proposed by B, waiting for A): company logo upload and settings. A's to-do is in docs/DECISIONS.md: the Supabase bucket `company-assets`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, the FormData change in `frontend/lib/api.ts`, and the Company settings changes in docs/api.md. When a task touches Storage, `lib/api.ts` or the Company settings section of docs/api.md, tell the user which of these items are still open. Never add a Storage policy for the `authenticated` role (D18 tokens have it).
- A: delete an item from this section when its decision is confirmed or rejected.

## Docs (read only the one you need)
- docs/assignment/spec.md: original requirements (given to us; do not edit)
- docs/schema.md: database tables (source of truth)
- docs/api.md: API contract between frontend and backend (source of truth)
- docs/templates.md: print layouts
- docs/PLAN.md: each person's responsibilities and timeline
- docs/TEAM-WORKFLOW.md: git workflow
- docs/DECISIONS.md: decisions and their status (Confirmed / Proposed / Open)
- docs/LOG.md: project log, newest first

## Stack
- Monorepo: `frontend/` (Next.js App Router, TypeScript, Tailwind) and `backend/` (NestJS, TypeScript)
- Database: Supabase Postgres (Singapore) through Prisma
  - `DATABASE_URL`: pooled connection (port 6543, add `?pgbouncer=true&connection_limit=1`)
  - `DIRECT_URL`: direct connection, used only for migrations
- Auth (D12): our own JWT in NestJS. Access token 15 min, returned in the body and kept in memory in the frontend (never localStorage). Refresh token 7 days in an httpOnly, Secure, SameSite=Lax cookie, stored hashed in `refresh_tokens`, rotated on refresh. Passwords hashed with bcrypt.
- Frontend calls `/api/*`, which a Next.js rewrite forwards to the backend (`BACKEND_URL`). The browser sees one site, so cookies are first-party and there is no CORS. Exception: LINE calls `/line/webhook` on the backend URL directly.
- API paths (D21): follow docs/api.md. Singular document paths (`/quotation`, `/invoice`, `/receipt`), `PUT` for edit, submit, approve and reject.
- Files: Supabase Storage bucket `company-assets`. Never write files to local disk.
- Live updates (D18): private Supabase Realtime broadcast to topics `user:<id>` and `admins`, payload ids and status only. The backend signs a short-lived Supabase token (`GET /realtime/token`); RLS on `realtime.messages` limits each user to their topics. The frontend refetches through our API.
- PDF: `@react-pdf/renderer` in the frontend, A4. Register the Sarabun font so Thai text renders.
- Notifications: LINE Messaging API (push) and email with nodemailer over SMTP.
- API docs: `@nestjs/swagger` served at `/docs`.
- Deploy: two Vercel projects (root directories `frontend` and `backend`), function region `sin1`.

## Commands
Run each in its own folder. First time: copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`.
- Install: `npm install` (in `backend/` and in `frontend/`)
- Dev: backend `npm run start:dev` (http://localhost:3001, Swagger at /docs); frontend `npm run dev` (http://localhost:3000, `/api/*` goes to `BACKEND_URL`)
- Build: `npm run build` (both)
- Lint: backend `npm run lint` (oxlint); frontend `npm run lint` (eslint)
- Test: backend `npm test` (vitest) and `npm run test:e2e`
- Prisma (in `backend/`, Prisma 7; URLs in `prisma.config.ts`, client generated to `src/generated/prisma` on install): `npm run prisma:generate`; apply migrations `npm run db:migrate` (deploy, uses `DIRECT_URL`); new migration `npm run db:migrate:dev -- --name <name>`; seed `npm run db:seed`

## Business rules
- Roles: ADMIN and USER. Users see and edit only their own documents. Admin sees everything, manages users, and approves or rejects.
- Status: DRAFT -> SUBMITTED -> APPROVED or REJECTED.
- The owner can edit or delete only DRAFT or REJECTED documents. Submit is allowed from DRAFT or REJECTED.
- APPROVED documents are locked. Nobody edits or deletes them.
- Admin can approve or reject only SUBMITTED documents. Rejecting needs a reason.
- Invoice: created directly, or from an APPROVED quotation (copy customer and items). One invoice per quotation (change proposed in D22, waiting for A).
- Receipt: only from an APPROVED invoice. The total of an invoice's non-rejected receipts must not exceed the invoice total.
- Numbers: `Q-YYYYMMDD-####`, `INV-YYYYMMDD-####`, `RC-YYYYMMDD-####` from `document_counters`, assigned on create inside a transaction.
- Every create, update, delete, submit, approve and reject writes an `activity_logs` row in the same transaction.
- On submit, notify all admins. On approve or reject, notify the owner. Each notification = in-app row + LINE (if linked) + email.
- Edit/delete rules (quotations and invoices; use `assertOwnerCanChange(doc, user)` from `src/common/`):
  - Order of checks: body validation (400) -> not found (404) -> not the owner, admins included (403) -> not DRAFT or REJECTED (409). The write also filters on the status, so a status change made in between gives 409.
  - PUT is a full update: replace all item rows and recalculate totals. Keep the status (REJECTED stays REJECTED) and the `rejectReason`. A missing `issueDate` keeps the stored one.
  - DELETE returns 204 with no body. Items go with the document (cascade).
  - UPDATE and DELETE activity logs include `{ number }`.
- Totals and VAT are calculated in the backend only. Ignore totals sent by the client. Prices exclude VAT. Use Decimal and round to 2 places.
- Show dates as DD/MM/YYYY. Currency is THB.

## Code rules
- Backend: one Nest module per feature. DTOs with class-validator. Global ValidationPipe with `whitelist` and `forbidNonWhitelisted`. Guards for JWT and roles. Check ownership in the service.
- Enable row level security on every table with no policies. Only the backend touches the database. The one exception is the realtime policies on `realtime.messages` (D18).
- Notifications (D17, D20): `notify(tx, event)` writes in-app rows inside the transaction. After commit, LINE and email start in parallel with a 5 s timeout each, passed to `waitUntil` from `@vercel/functions`, so the response does not wait. A failed send is logged and never fails the request.
- Request logging middleware: method, path, status, duration in ms, user id.
- No CORS needed in production (same-site via `/api`). Allow `FRONTEND_URL` only for local development.
- Never commit `.env`. Add every new variable to `.env.example`.
- Frontend: all API calls go through `frontend/lib/api.ts`, with types that match docs/api.md.
- Typed API functions for each feature live in lib/<feature>-api.ts and call api().

## For B and C: auth helpers
- Backend: every route needs a login by default (global guards). Import from `src/auth/index.js`:
  - `@Public()` on a route or controller that needs no login (e.g. the LINE webhook).
  - `@Roles('ADMIN')` for admin-only routes (403 otherwise). No decorator = any logged-in user.
  - `@CurrentUser() user: AuthUser` gives `{ id, role }`. Use `user.id` for ownership checks in the service.
- Frontend: call `api<T>(path, { method, body })` from `@/lib/api`, with the backend path (e.g. `api<Quotation>('/quotation/' + id)`). It adds the token, refreshes once on a 401 and retries, and throws `ApiError` (`.status`, `.message`). Never use `fetch` directly. `useAuth()` from `@/components/auth-provider` gives `user`; wrap pages in `<RequireAuth>`.

## Ownership
Who owns what, and when it is due: docs/PLAN.md. A = Dear (lead), B = Risa, C = P (no Claude Code).

Only A changes shared files: `backend/prisma/schema.prisma`, auth, the app layout, the base of `frontend/lib/api.ts`, docs/schema.md and docs/api.md. Everyone else asks A.

## Working style
- For a new module, plan first and wait for approval before writing code.
- Work in small steps. After each step, make sure build and lint pass, then give a short summary.
- If the docs and the code disagree, stop and ask. Never silently change the API contract.
- Keep answers short.
