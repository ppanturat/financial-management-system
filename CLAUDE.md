# Financial Management System (FMS)

Test project for our cooperative senior project: a web app for quotations, invoices and receipts, with approvals, notifications, user roles and A4 PDF printing.
Deadlines: all required features work online by 13 Dec 2026. 14 Dec is the buffer. 15 Dec is the hard deadline.

## Docs (read only the one you need)
- docs/TECHNICAL.md: how the system works, for a new developer or our advisor
- docs/ARCHITECTURE.md: Mermaid diagrams (system, ER, login and refresh, document status)
- docs/assignment/spec.md: original requirements (given to us; do not edit)
- docs/schema.md: database tables (source of truth)
- docs/api.md: API contract between frontend and backend (source of truth), incl. the edit/delete rules
- docs/templates.md: print layouts
- docs/DESIGN.md: UI rules (type, colours, buttons, layout, words)
- docs/PLAN.md: each person's responsibilities and timeline
- docs/TEAM-WORKFLOW.md: git workflow
- docs/DECISIONS.md: decisions and their status (Confirmed / Proposed / Open / Replaced)
- docs/LOG.md: project log, newest first
- docs/LIVE-CHECKS.md: what to test on the live site

## Stack
- Monorepo: `frontend/` (Next.js App Router, TypeScript, Tailwind) and `backend/` (NestJS, TypeScript).
- Database: Supabase Postgres (Singapore) through Prisma 7 with the `PrismaPg` driver adapter (Prisma talks to Postgres through the `pg` package).
  - `DATABASE_URL`: pooled connection (port 6543), shared by the app's short-lived serverless functions. No `?pgbouncer=true&connection_limit=1`: PrismaPg does not use them.
  - `DIRECT_URL`: direct connection, used only for migrations and seeds.
- Auth ([D12](docs/DECISIONS.md#d12)): our own JWT in NestJS.
  - Access token: 15 min, returned in the body, kept in memory in the frontend (never localStorage).
  - Refresh token: 7 days, in an httpOnly, Secure, SameSite=Lax cookie. Stored hashed in `refresh_tokens`, rotated on refresh.
  - Passwords: hashed with bcrypt (the `bcryptjs` package).
- The frontend calls `/api/*`. A Next.js rewrite forwards it to the backend (`BACKEND_URL`). The browser sees one site, so cookies are first-party and there is no CORS. Exception: LINE calls `/line/webhook` on the backend URL directly.
- API paths ([D21](docs/DECISIONS.md#d21)): follow docs/api.md. Singular document paths (`/quotation`, `/invoice`, `/receipt`). `PUT` for edit, submit, approve and reject.
- Files: Supabase Storage bucket `company-assets`. Never write files to local disk.
- Live updates ([D18](docs/DECISIONS.md#d18)): private Supabase Realtime broadcast to topics `user:<id>` and `admins`.
  - Payload: ids and status only, so no names or amounts leak. The frontend refetches through our API.
  - The backend signs a short-lived Supabase token (`GET /realtime/token`).
  - RLS on `realtime.messages` limits each user to their topics.
- PDF: `@react-pdf/renderer` in the frontend, A4, Poppins font. No Thai text in PDFs for now ([D26](docs/DECISIONS.md#d26)).
- Notifications: LINE Messaging API (push) and email with nodemailer over SMTP.
- API docs: `@nestjs/swagger` served at `/docs`.
- Deploy ([D14](docs/DECISIONS.md#d14)): three Vercel projects: frontend and backend (root directories `frontend` and `backend`, function region `sin1`), and Storybook (static, root `frontend`). Only `main` deploys.

## Commands
Run each in its own folder. First time: copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`.
- Install: `npm ci` (in `backend/` and in `frontend/`). Not `npm install`: on Windows it breaks `frontend/package-lock.json` for Linux (README, Troubleshooting).
- Dev: backend `npm run start:dev` (http://localhost:3001, Swagger at /docs). Frontend `npm run dev` (http://localhost:3000, `/api/*` goes to `BACKEND_URL`).
- Build: `npm run build` (both)
- Lint: backend `npm run lint` (oxlint). Frontend `npm run lint` (eslint).
- Test: `npm test` in both apps (vitest; the frontend also uses Testing Library), backend also `npm run test:e2e`. Everything with a report: `npm run test:report` (writes `docs/test-results/`).
- Prisma (in `backend/`). URLs are in `prisma.config.ts`. The client is generated to `src/generated/prisma` on install.
  - Generate: `npm run prisma:generate`.
  - Apply migrations: `npm run db:migrate` (deploy, uses `DIRECT_URL`).
  - New migration: `npm run db:migrate:dev -- --name <name>`.
  - Seed: `npm run db:seed`.
- Storybook (in `frontend/`, [D30](docs/DECISIONS.md#d30)): `npm run storybook` (http://localhost:6006), static build `npm run build-storybook`.

## Business rules
- Roles: ADMIN and USER. Users see and edit only their own documents. Admin sees everything, manages users, and approves or rejects.
- Status: DRAFT -> SUBMITTED -> APPROVED or REJECTED.
- The owner can edit or delete only DRAFT or REJECTED documents. Submit is allowed from DRAFT or REJECTED.
- APPROVED documents are locked. Nobody edits or deletes them.
- Admin can approve or reject only SUBMITTED documents. Rejecting needs a reason.
- Edit and delete (quotations, invoices and receipts): use `assertOwnerCanChange(doc, user)` from `src/common/`. Admins who are not the owner get 403 too. The order of checks, PUT and DELETE details are in docs/api.md, "Edit and delete rules".
- Invoice: created directly, or from an APPROVED quotation (copy customer and items).
- One APPROVED quotation may have many invoices ([D22](docs/DECISIONS.md#d22)). The subtotal of its invoices that are not REJECTED must not exceed the quotation subtotal (409 otherwise). Lock the quotation row, then re-sum.
- Receipt: only from an APPROVED invoice. The total of an invoice's non-rejected receipts must not exceed the invoice total. Other rules: docs/api.md, Receipt ([D25](docs/DECISIONS.md#d25)).
- Numbers: `Q-YYYYMMDD-####`, `INV-YYYYMMDD-####`, `RC-YYYYMMDD-####` from `document_counters`, assigned on create inside a transaction.
- Every create, update, delete, submit, approve and reject writes an `activity_logs` row in the same transaction.
- On submit, notify all admins. On approve or reject, notify the owner. Each notification = in-app row + LINE (if linked) + email.
- Approve saves `template_snapshot`; PDFs of approved documents use it ([D29](docs/DECISIONS.md#d29)).
- Totals and VAT are calculated in the backend only. Never use totals sent by the client: the DTOs have no total fields, so a total in the body is a 400. Prices exclude VAT. Use Decimal and round to 2 places.
- Show dates as DD/MM/YYYY. Currency is THB.

## Code rules
- Backend: one Nest module per feature. DTOs with class-validator. Global ValidationPipe with `whitelist` and `forbidNonWhitelisted`. Guards for JWT and roles. Check ownership in the service.
- Enable row level security on every table, with no policies. Only the backend touches the database. The one exception is the realtime policies on `realtime.messages` ([D18](docs/DECISIONS.md#d18)).
- Notifications ([D17](docs/DECISIONS.md#d17), [D20](docs/DECISIONS.md#d20)): `notify(tx, event)` writes in-app rows inside the transaction. After commit, LINE and email start in parallel with a 5 s timeout each. They are passed to `waitUntil` from `@vercel/functions`, which keeps the function running after the response is sent, so the response does not wait. A failed send is logged and never fails the request.
- Request logging middleware: method, path, status, duration in ms, user id.
- No CORS needed in production (same-site via `/api`). Allow `FRONTEND_URL` only for local development.
- Never commit `.env`. Add every new variable to `.env.example`.
- New screens and shared components get a `.stories.tsx` next to them ([D30](docs/DECISIONS.md#d30)).
- Frontend: all API calls go through `frontend/lib/api.ts`, with types that match docs/api.md.
  - Typed API functions for each feature live in `lib/<feature>-api.ts` and call `api()`.

## For B and C: auth helpers
- Backend: every route needs a login by default (global guards). Import from `src/auth/index.js`:
  - `@Public()` on a route or controller that needs no login (e.g. the LINE webhook).
  - `@Roles('ADMIN')` for admin-only routes (403 otherwise). No decorator = any logged-in user.
  - `@CurrentUser() user: AuthUser` gives `{ id, role }`. Use `user.id` for ownership checks in the service.
- Frontend:
  - Call `api<T>(path, { method, body })` from `@/lib/api` with the backend path (e.g. `api<Quotation>('/quotation/' + id)`).
  - `api()` adds the token, refreshes once on a 401 and retries, and throws `ApiError` (`.status`, `.message`).
  - Never use `fetch` directly.
  - `useAuth()` from `@/components/auth-provider` gives `user`.
  - Wrap pages in `<RequireAuth>`.

## Ownership
Who owns what, and when it is due: docs/PLAN.md. A = Dear (lead), B = Risa, C = P (no Claude Code).

Only A changes shared files: `backend/prisma/schema.prisma`, auth, the app layout, the base of `frontend/lib/api.ts`, docs/schema.md and docs/api.md. Everyone else asks A.

## Working style
- For a new module, plan first and wait for approval before writing code.
- Work in small steps. After each step, make sure build and lint pass, then give a short summary.
- If the docs and the code disagree, stop and ask. Never silently change the API contract.
- Keep answers short.
- Every PR or decision reference in docs is a link.
  - PR: `[PR #12](https://github.com/ppanturat/financial-management-system/pull/12)`.
  - Decision: `[D22](DECISIONS.md#d22)`, with a relative path from the file it is in (`docs/DECISIONS.md#d22` from CLAUDE.md, `#d22` inside DECISIONS.md).
  - Make sure each anchor exists. Each ID in DECISIONS.md has `<a id="dN"></a>`; add one for a new ID.
- After finishing any docs/PLAN.md task, tick it in PLAN.md (with the linked PR) and add a docs/LOG.md line in the same PR, so the plan stays live.
- When you finish a For X: item, move it to Done with its PR link in the same PR.
