# Decisions

Architecture and process decisions and their status. History is in docs/LOG.md.
Anyone can propose a decision in a pull request. A approves anything that changes a shared file (schema, auth, api.md, CLAUDE.md).
Status: Confirmed = agreed, build to it. Proposed = written up, waiting for A. Open = not decided yet.
Roles: A = Dear (lead), B = Risa, C = P.

## Confirmed
| ID | Decision | Owner |
| --- | --- | --- |
| D1 | Backend: NestJS (TypeScript). | A |
| D2 | Task split as in docs/PLAN.md. | All |
| D3 | Scope: all required features incl. PDF, email, LINE, realtime. Online by the night of 13 Dec, buffer 14 Dec, hard deadline 15 Dec. Optional items (dashboard, payment gateway, etc.) decided on the evening of 13 Dec, only if every required item is done. | All |
| D4 | Line items in one document_items table. Numbers Q-/INV-/RC-YYYYMMDD-#### from document_counters inside a transaction. | A |
| D5 | created_by on every document; users see only their own; activity_logs carry doc_type and doc_id. | A |
| D6 | invoices.quotation_id nullable and unique (one invoice per quotation). Change proposed in D22. | B |
| D7 | DRAFT and REJECTED can be edited, deleted and (re)submitted; APPROVED is locked. | A |
| D8 | An Admin may approve their own documents. activity_logs record both creator and approver: the creator is `created_by`, the approver is the `actor_id` of the APPROVE row in activity_logs. | A |
| D9 | Several receipts per invoice; non-rejected receipts cannot exceed the invoice total. | B |
| D10 | Realtime sends ids and status only; the frontend refetches through the API. | B |
| D11 | Notification failures are logged and never fail the request; no job queue. How sends run is set by D17. | A, B |
| D12 | Tokens: access token kept in memory in the frontend; refresh token in an httpOnly, Secure, SameSite=Lax cookie set by the backend. The frontend rewrites `/api/*` to the backend, so the browser sees one site (cookie is first-party, no CORS). | A |
| D13 | LINE linking: the app shows the user a one-time code, the user sends it to our LINE OA, and the webhook saves their LINE user id. | A |
| D14 | Two Vercel projects (frontend, backend), region sin1; Supabase Postgres in Singapore; Dockerfile still a deliverable. | A |
| D15 | Receipts: lock the invoice row (SELECT ... FOR UPDATE) in the transaction, then re-sum non-rejected receipts. Runs on receipt create, edit, and resubmit from REJECTED. | B |
| D16 | Timestamps stored in UTC. Business dates (number prefix, counter day, default document dates) computed in Asia/Bangkok with one shared helper. | A |
| D17 | The in-app notification row is written inside the transaction. After commit, LINE and email start in parallel, each with a 5 s timeout, passed to `waitUntil` from `@vercel/functions`, so the response does not wait. Failures are logged. Fallback if B's test fails: await the sends in parallel and document submit/approve/reject as exempt from <300 ms. | A, B |
| D18 | Realtime is private from the start. Topics: `user:<id>` (document owner) and `admins` (all admins). Broadcast only, payload `{ docType, id, status }`. The backend signs a short-lived Supabase token for the logged-in user (`GET /realtime/token`), and RLS policies on `realtime.messages` limit each user to their own topics. A sets up the token, policies and Supabase settings; B builds the frontend subscription. Fallback: if private is not working by Sun 13 noon, switch on public access for the demo (payload has no names or amounts) and fix it on 14 Dec. | A (setup), B (UI) |
| D20 | B owns the backend notifications module (in-app rows, email, list API). A writes a stub `notify()` on Fri morning (in-app row only) with the agreed event shape in api.md, and calls it from the approval flow. Sat: B adds email, A adds the LINE sender inside it. | B (owner), A |
| D21 | API paths follow spec section 5: singular document paths (`/quotation`, `/invoice`, `/receipt`), `PUT` for edit, submit, approve and reject. `/notifications` stays plural as in the spec. Routes not in the spec (users, activity logs, settings, LINE, realtime) keep the names in api.md. | A |

## Proposed (waiting for A)
| ID | Decision | Owner |
| --- | --- | --- |
| D22 | One approved quotation can have many invoices (deposit, milestones, balance). `invoices.quotation_id` stays nullable and keeps a normal index but is no longer unique. `POST /invoice/from-quotation/:quotationId` takes an optional body `{ "percent": "40.00" }` (above 0, at most 100). Omitted or 100 copies the items and amounts. Below 100 makes one line "N% of quotation <number>" (quantity 1), with VAT from the quotation's rate. Cap: for one quotation, the subtotal (before VAT) of all its invoices that are not REJECTED (DRAFT, SUBMITTED, APPROVED) must not exceed the quotation subtotal, otherwise 409. In the transaction, lock the quotation row (SELECT ... FOR UPDATE), then re-sum. Runs on invoice create, edit and resubmit from REJECTED (same pattern as D15). Receipts are unchanged (D9). Replaces D6 if confirmed. | B (owner), A |
| D23 | Company logo and settings (step 6). The logo is uploaded through the backend (`POST /settings/company/logo`) with the Supabase secret key into the public bucket `company-assets`. There is no Storage policy, and none for `authenticated` may be added, because D18 gives every user a token with that role. The file type is checked by its first bytes (PNG or JPG), max 2 MB, and every upload gets a new object name. `PATCH /settings/company` rejects `logoUrl`; only the upload sets it. | B (owner), A |

### D22: changes for A (A's files, apply only when D22 is confirmed)
- `backend/prisma/schema.prisma`, model Invoice: change `quotationId String? @unique @map("quotation_id") @db.Uuid` to `quotationId String? @map("quotation_id") @db.Uuid`, and add `@@index([quotationId])`. In model Quotation: change `invoice Invoice?` to `invoices Invoice[]`. Then a new migration, deployed to the shared database.
- `docs/schema.md`, invoices table: change `nullable, FK quotations, unique` to `nullable, FK quotations, indexed (not unique, D22)`.
- `docs/api.md`, invoice section: change "quotation must be APPROVED and not invoiced yet (D6)" to "quotation must be APPROVED; optional body `{ "percent": "40.00" }` (default 100); 409 if the invoices from this quotation would exceed its subtotal (D22)".
- `docs/api.md`, quotation detail response: add `invoicedSubtotal` and `remainingSubtotal` (strings) so B's convert screen can show what is left.
- `CLAUDE.md` business rules: replace "One invoice per quotation." with the D22 rule. Delete the "Pending changes" section.
- In the quotation module: do not use `quotation.invoice`; after the change it is a list.

### D23: changes for A (Supabase dashboard and A's files, needed for the logo upload)
- Supabase Storage: create the bucket `company-assets` with Public ON, file size limit 2 MB, allowed MIME types `image/png` and `image/jpeg`. Add no policies: the backend uploads with the secret key, which bypasses RLS.
- Environment: set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the Vercel backend project and in your local `backend/.env` (backend only, never in the frontend). Confirm the names, because D18 reuses the secret key. Only the logo upload needs them (it answers 503 without them). Both are already in `backend/.env.example`.
- `frontend/lib/api.ts`, in `send()`: when `opts.body instanceof FormData`, send it as is, with no `Content-Type` header and no `JSON.stringify` (the browser adds the multipart boundary). B adds this as its own commit in the frontend PR; approve it there.
- `docs/api.md`, Company settings: PATCH takes the fields of docs/schema.md except `logo_url` (a `logoUrl` in the body is a 400). The logo route can answer 400 (no file, or not PNG or JPG), 413 (over 2 MB), 502 (storage refused) and 503 (storage not configured). GET also returns `defaultVatRate` (string, "7.00"), `defaultQuoteValidDays` and `updatedAt`.

## Open
(none)
