# Project log

What happened and why, so anyone can catch up. Newest first. One short entry per day, written by whoever opens the evening PR. Refer to decisions by ID (docs/DECISIONS.md).

## 2026-12-11 (Fri)
- B: invoice module merged (PR #11): POST /invoice, GET /invoice, GET /invoice/:id, plus shared helpers in `backend/src/common`.
- B proposed D22: one quotation can have many invoices, capped at the quotation subtotal. Waiting for A. It needs a schema change and doc updates that only A may make (listed in D22).
- B: from-quotation merged (PR #19): `POST /invoice/from-quotation/:quotationId` with optional `percent` and the D22 cap.
- B: `PUT /invoice/:id` and `DELETE /invoice/:id` (owner only, DRAFT or REJECTED; the D22 cap is re-checked on every save). New shared helpers `ownerChangeableWhere` and `statusChangedToConflict(label)` in `backend/src/common/document-write.ts`. For A: `quotation.service.ts` has private copies of both; after the deadline they can switch to the common ones. Not urgent.
- B: invoice approval: `PUT /invoice/:id/submit`, `/approve` and `/reject`, same rules and notifications as quotation (via `common/approval.ts`). The D22 cap is re-checked only on resubmit from REJECTED (a REJECTED invoice is outside the sum, so submitting adds it back); submit from DRAFT and approve add nothing, so they skip it. `InvoiceModule` now imports `NotificationsModule`.
- B: invoice screens (frontend): list, detail with submit/approve/reject and the reject-reason dialog, create and edit form, and "from quotation" with the percent field. Shared pieces for everyone are in frontend/components/doc/ (Button, Banner, Card, Field, Dialog, reject and delete dialogs, items editor, error banner), lib/use-load.ts and lib/invoice-api.ts. For A: the quotation screens are still a placeholder, so reuse these instead of making new ones. lib/invoice-api.ts calls api(), so every request still goes through it; CLAUDE.md could say "typed functions per feature live in lib/<feature>-api.ts and call api()". The "left to invoice" amount shows once the quotation response has invoicedSubtotal and remainingSubtotal (D22, A). History (activity logs) and Record payment (receipts) are not built yet.
- B: company settings backend: `GET` and `PATCH /settings/company` and `POST /settings/company/logo` (Supabase Storage, PNG or JPG, max 2 MB). B proposed D23; A's to-do (bucket, env vars, `lib/api.ts` FormData, `docs/api.md`) is in docs/DECISIONS.md. The PDF buttons work once this is merged and deployed.
- B: company settings screen (frontend, `/settings/company`, admins only): edit company details, printed text and bank details (only changed fields are sent), and upload the logo (choose, preview, Upload). For A: `send()` in `lib/api.ts` now passes a FormData body through without JSON.stringify and without a Content-Type header (its own commit in the PR, needs your approval). The logo works online only after the D23 bucket and env vars exist. Default VAT rate and quote validity are not on the screen: no form reads them yet.

## 2026-12-10 (Thu)
- Repo created with docs/ and CLAUDE.md (no app code yet).
- Team meeting. Roles: A = Dear (lead), B = Risa, C = P.
  - Confirmed as proposed: D1-D7, D9-D11, D13, D14.
  - Decided: D8 (Admin may approve own documents), D15 (lock the invoice row for receipts), D16 (Bangkok business dates), D18 (private realtime channel).
  - Proposed, waiting for A: D12 (refresh token in an httpOnly cookie), D17 (LINE and email after the response; changes D11), D18 rollout.
- Added docs/DECISIONS.md and docs/LOG.md (B).
- PR #1 (decisions, log) merged by B.
- PLAN.md reorganized by person; CLAUDE.md Ownership now points to it. Original assignment moved to docs/assignment/. Open: D20 (notifications module owner) (B).
- A confirmed D12 (refresh token cookie, `/api` rewrite), D17 (sends after the response with waitUntil), D18 (private realtime from the start; A sets up, B builds UI), D20 (B owns notifications, A writes the stub) and new D21 (API paths follow the spec: singular, PUT). api.md updated to match. Nothing proposed or open (A).
- Next: A scaffolds frontend/ and backend/ and deploys; B tests a deploy and sketches invoice and receipt screens; C sets up the LINE OA and email sender.
- Evening (A):
  - Docs: clarified D8, D13, the LINE link expiry and the refresh cookie path.
  - Supabase project in Singapore. Scaffolded `frontend/` (Next.js) and `backend/` (NestJS).
  - Prisma 7 chosen: client generated to `backend/src/generated/prisma`, pg driver adapter (`PrismaPg`), URLs in `prisma.config.ts`. Init and RLS migrations applied, one admin seeded.
  - Deployed two Vercel projects, both in sin1:
    - fms-frontend: https://fms-frontend-bbtea.vercel.app
    - fms-backend: https://fms-backend-bbtea.vercel.app
  - Fixes for Vercel:
    - bcrypt replaced by bcryptjs (no native build).
    - `prisma generate` added to the build script.
    - `main.ts` no longer awaits `bootstrap()`. Awaiting it made every request fail with FUNCTION_INVOCATION_FAILED.
  - `?pgbouncer=true&connection_limit=1` removed from `DATABASE_URL`: Prisma 7 with `PrismaPg` does not use them. `PrismaPg` now times out after 5 s instead of hanging.
  - Auth (D12) merged (PR #7) and verified on the live site: login, refresh with rotation, logout, `/auth/me`. Guards are global, so every route needs a login unless it is marked `@Public()`.
  - Note: eduroam blocks Postgres (the connection opens, then nothing comes back). Use a phone hotspot for local DB work.
  - `/health` is on the backend URL. The frontend's path is `/api/health`; the frontend's own `/health` is a 404.
