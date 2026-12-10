# Financial Management System (FMS)

Test project for our cooperative senior project. All required features must work online by 13 Dec 2026. 14 Dec is the buffer, 15 Dec is the hard deadline.
Web app for Quotations, Invoices and Receipts with approvals, notifications, roles and A4 PDF printing.

## Docs (read only the one you need)
- docs/spec.md: original requirements
- docs/schema.md: database tables (source of truth)
- docs/api.md: API contract between frontend and backend (source of truth)
- docs/templates.md: print layouts
- docs/PLAN.md: checklist and owners
- docs/TEAM-WORKFLOW.md: git workflow
- docs/DECISIONS.md: decisions and their status (Confirmed / Proposed / Open)
- docs/LOG.md: project log, newest first

## Stack
- Monorepo: `frontend/` (Next.js App Router, TypeScript, Tailwind) and `backend/` (NestJS, TypeScript)
- Database: Supabase Postgres (Singapore) through Prisma
  - `DATABASE_URL`: pooled connection (port 6543, add `?pgbouncer=true&connection_limit=1`)
  - `DIRECT_URL`: direct connection, used only for migrations
- Auth: our own JWT in NestJS. Access token 15 min, refresh token 7 days, stored hashed in `refresh_tokens`. Passwords hashed with bcrypt.
- Files: Supabase Storage bucket `company-assets`. Never write files to local disk.
- Live updates: after a change, the backend sends a Supabase Realtime broadcast with ids and status only. The frontend then refetches through our API.
- PDF: `@react-pdf/renderer` in the frontend, A4. Register the Sarabun font so Thai text renders.
- Notifications: LINE Messaging API (push) and email with nodemailer over SMTP.
- API docs: `@nestjs/swagger` served at `/docs`.
- Deploy: two Vercel projects (root directories `frontend` and `backend`), function region `sin1`.

## Commands
(Fill in after scaffolding: install, dev, build, lint, migrate, seed.)

## Business rules
- Roles: ADMIN and USER. Users see and edit only their own documents. Admin sees everything, manages users, and approves or rejects.
- Status: DRAFT -> SUBMITTED -> APPROVED or REJECTED.
- The owner can edit or delete only DRAFT or REJECTED documents. Submit is allowed from DRAFT or REJECTED.
- APPROVED documents are locked. Nobody edits or deletes them.
- Admin can approve or reject only SUBMITTED documents. Rejecting needs a reason.
- Invoice: created directly, or from an APPROVED quotation (copy customer and items). One invoice per quotation.
- Receipt: only from an APPROVED invoice. The total of an invoice's non-rejected receipts must not exceed the invoice total.
- Numbers: `Q-YYYYMMDD-####`, `INV-YYYYMMDD-####`, `RC-YYYYMMDD-####` from `document_counters`, assigned on create inside a transaction.
- Every create, update, delete, submit, approve and reject writes an `activity_logs` row in the same transaction.
- On submit, notify all admins. On approve or reject, notify the owner. Each notification = in-app row + LINE (if linked) + email.
- Totals and VAT are calculated in the backend only. Ignore totals sent by the client. Prices exclude VAT. Use Decimal and round to 2 places.
- Show dates as DD/MM/YYYY. Currency is THB.

## Code rules
- Backend: one Nest module per feature. DTOs with class-validator. Global ValidationPipe with `whitelist` and `forbidNonWhitelisted`. Guards for JWT and roles. Check ownership in the service.
- Enable row level security on every table with no policies. Only the backend touches the database.
- A failed LINE or email send is logged and never fails the request. Await sends before responding, because Vercel stops work after the response.
- Request logging middleware: method, path, status, duration in ms, user id.
- CORS allows only `FRONTEND_URL`.
- Never commit `.env`. Add every new variable to `.env.example`.
- Frontend: all API calls go through `frontend/lib/api.ts`, with types that match docs/api.md.

## Ownership
- A (lead): setup, schema and migrations, auth, users, approval flow, activity logs, quotations, app layout, LINE linking and sending, Swagger, Dockerfile, `.env.example`, deployment
- B: invoices, receipts, company settings and logo upload, email sending, realtime, responsive UI
- C (no Claude Code): PDF templates, LINE and email account setup, sample data, setup guide, testing, demo video

Only A changes shared files: `backend/prisma/schema.prisma`, auth, the app layout, the base of `frontend/lib/api.ts`, docs/schema.md and docs/api.md. Everyone else asks A.

## Working style
- For a new module, plan first and wait for approval before writing code.
- Work in small steps. After each step, make sure build and lint pass, then give a short summary.
- If the docs and the code disagree, stop and ask. Never silently change the API contract.
- Keep answers short.
