# Decisions

Architecture and process decisions and their status. History is in docs/LOG.md.
- Anyone can propose a decision in a pull request. A approves anything that changes a shared file (schema, auth, api.md, CLAUDE.md).
- Status: Confirmed = agreed, build to it. Proposed = written up, waiting for A. Open = not decided yet. Replaced = no longer in force; see the decision that replaced it.
- IDs are never reused or renumbered. <a id="d19"></a>D19: not used.
- Roles: A = Dear (lead), B = Risa, C = P.

## Confirmed
| ID | Decision | Owner |
| --- | --- | --- |
| <a id="d1"></a>D1 | Backend: NestJS (TypeScript). | A |
| <a id="d2"></a>D2 | Task split as in docs/PLAN.md. | All |
| <a id="d3"></a>D3 | Scope: all required features incl. PDF, email, LINE, realtime. Online by the night of 13 Dec, buffer 14 Dec, hard deadline 15 Dec. Optional items (dashboard, payment gateway, etc.) decided on the evening of 13 Dec, only if every required item is done. | All |
| <a id="d4"></a>D4 | Line items in one document_items table. Numbers Q-/INV-/RC-YYYYMMDD-#### from document_counters inside a transaction. | A |
| <a id="d5"></a>D5 | created_by on every document. Users see only their own. activity_logs carry doc_type and doc_id. | A |
| <a id="d7"></a>D7 | DRAFT and REJECTED can be edited, deleted and (re)submitted. APPROVED is locked. | A |
| <a id="d8"></a>D8 | An Admin may approve their own documents. activity_logs record both creator and approver: the creator is `created_by`, the approver is the `actor_id` of the APPROVE row in activity_logs. | A |
| <a id="d9"></a>D9 | Several receipts per invoice. Non-rejected receipts cannot exceed the invoice total. | B |
| <a id="d10"></a>D10 | Realtime sends ids and status only. The frontend refetches through the API. | B |
| <a id="d11"></a>D11 | Notification failures are logged and never fail the request. No job queue. How sends run is set by [D17](#d17). | A, B |
| <a id="d12"></a>D12 | Tokens: the access token is kept in memory in the frontend. The refresh token is in an httpOnly, Secure, SameSite=Lax cookie set by the backend. The frontend rewrites `/api/*` to the backend, so the browser sees one site (cookie is first-party, no CORS). | A |
| <a id="d13"></a>D13 | LINE linking: the app shows the user a one-time code, the user sends it to our LINE OA, and the webhook saves their LINE user id. | A |
| <a id="d14"></a>D14 | Two Vercel projects (frontend, backend), region sin1. Supabase Postgres in Singapore. Dockerfile still a deliverable. | A |
| <a id="d15"></a>D15 | Receipts: lock the invoice row (SELECT ... FOR UPDATE) in the transaction, then re-sum non-rejected receipts. Runs on receipt create, edit, and resubmit from REJECTED. | B |
| <a id="d16"></a>D16 | Timestamps stored in UTC. Business dates (number prefix, counter day, default document dates) computed in Asia/Bangkok with one shared helper. | A |
| <a id="d17"></a>D17 | The in-app notification row is written inside the transaction. After commit, LINE and email start in parallel, each with a 5 s timeout, passed to `waitUntil` from `@vercel/functions`, so the response does not wait. Failures are logged. Fallback if B's test fails: await the sends in parallel and document submit/approve/reject as exempt from <300 ms. | A, B |
| <a id="d18"></a>D18 | Realtime is private from the start. Topics: `user:<id>` (document owner) and `admins` (all admins). Broadcast only, payload `{ docType, id, status }`. The backend signs a short-lived Supabase token for the logged-in user (`GET /realtime/token`), and RLS policies on `realtime.messages` limit each user to their own topics. A sets up the token, policies and Supabase settings; B builds the frontend subscription. Fallback: if private is not working by Sun 13 noon, switch on public access for the demo (payload has no names or amounts) and fix it on 14 Dec. | A (setup), B (UI) |
| <a id="d20"></a>D20 | B owns the backend notifications module (in-app rows, email, list API). A writes a stub `notify()` on Fri morning (in-app row only) with the agreed event shape in api.md, and calls it from the approval flow. Sat: B adds email, A adds the LINE sender inside it. | B (owner), A |
| <a id="d21"></a>D21 | API paths follow spec section 5: singular document paths (`/quotation`, `/invoice`, `/receipt`), `PUT` for edit, submit, approve and reject. `/notifications` stays plural as in the spec. Routes not in the spec (users, activity logs, settings, LINE, realtime) keep the names in api.md. | A |
| <a id="d22"></a>D22 | One approved quotation can have many invoices (deposit, milestones, balance). `invoices.quotation_id` stays nullable and keeps a normal index but is no longer unique. `POST /invoice/from-quotation/:quotationId` takes an optional body `{ "percent": "40.00" }` (above 0, at most 100). Omitted or 100 copies the items and amounts. Below 100 makes one line "N% of quotation <number>" (quantity 1), with VAT from the quotation's rate. Cap: for one quotation, the subtotal (before VAT) of all its invoices that are not REJECTED (DRAFT, SUBMITTED, APPROVED) must not exceed the quotation subtotal, otherwise 409. In the transaction, lock the quotation row (SELECT ... FOR UPDATE), then re-sum. Runs on invoice create, edit and resubmit from REJECTED (same pattern as [D15](#d15)). Receipts are unchanged ([D9](#d9)). Replaces [D6](#d6). | B (owner), A |
| <a id="d23"></a>D23 | Company logo and settings (step 6). The logo is uploaded through the backend (`POST /settings/company/logo`) with the Supabase secret key into the public bucket `company-assets`. There is no Storage policy, and none for `authenticated` may be added, because [D18](#d18) gives every user a token with that role. The file type is checked by its first bytes (PNG or JPG), max 2 MB, and every upload gets a new object name. `PATCH /settings/company` rejects `logoUrl`; only the upload sets it. | B (owner), A |
| <a id="d24"></a>D24 | Optional task: per-company print template editor, built by C ([PR #56](https://github.com/ppanturat/financial-management-system/pull/56)). One JSON object `company_settings.template_config` (default `{}` = the built-in look) holds the accent colour, the three titles, four on/off sections (logo, bank details, notes, signatures) and optional terms. `GET /settings/company` returns it complete; `PATCH` (ADMIN only) merges a partial one. The admin page `/settings/template` edits it with a live preview. It is applied when a PDF is drawn, so it changes documents that are not approved yet; approved documents keep their own copy ([D29](#d29)). | C |
| <a id="d25"></a>D25 | Receipts (step 7). A receipt belongs to the invoice owner (`created_by` = invoice owner), also when an Admin records the payment: the owner submits it and an Admin approves it, as for an invoice made from a quotation. The activity log names whoever recorded it. `invoiceId` and the customer are fixed on create (`PUT` rejects `invoiceId`). The [D9](#d9) cap counts DRAFT, SUBMITTED and APPROVED receipts, so a forgotten DRAFT holds its amount until the owner deletes it. Invoice responses add `remainingAmount` (total minus the receipts that are not REJECTED, never below 0) for the receipt form. `GET /receipt?invoiceId=` lists the receipts of one invoice. | B (owner), A |
| <a id="d26"></a>D26 | No Thai text in PDFs for now; PDFs use Poppins (team decision, 12 Dec). | All |
| <a id="d27"></a>D27 | Amounts: a line's unit price may be 0 (free item), but a quotation or invoice subtotal must be above 0. From-quotation percent is above 0 up to 100. (A, 12 Dec) | A |
| <a id="d28"></a>D28 | Dashboard built early on 12 Dec (spec 9). [D3](#d3) said optionals wait for 13 Dec evening, but all of A's required work is done and the live e2e passed 43/43, so A brought it forward. Read-only `GET /dashboard` plus the dashboard page; no schema change. | A |
| <a id="d29"></a>D29 | Approved documents keep the template they were approved with ([D24](#d24)). Quotations, invoices and receipts have a nullable `template_snapshot` (jsonb). Approve writes a complete copy of the current `template_config` in the same transaction as the status change; submit and reject do not touch it. The PDF uses the snapshot when there is one, otherwise the current template (DRAFT, SUBMITTED, REJECTED). Documents already APPROVED on 13 Dec were backfilled in the migration. Single-document responses return `templateSnapshot`; lists do not. Agreed by A, B and C on 13 Dec. | A |
| <a id="d30"></a>D30 | Storybook for shared components, dev-only, not deployed. `@storybook/nextjs-vite` 11 in `frontend/` (dev dependencies only), with Tailwind through `@tailwindcss/vite`, `globals.css` and the Poppins and Prompt fonts. Every screen and component has stories, including the 3 PDFs in the real viewer (DRAFT with watermark, APPROVED with and without `templateSnapshot`, default and custom template) and the print pages. Stories sit next to their components (`*.stories.tsx`); the screens use a mock API (`frontend/.storybook/mocks/`) that answers `/api/*` in the browser, so no real request is sent and realtime is off. `tsconfig.json` excludes the stories and `.storybook`, so `next build` and the Vercel build never see them; `npx tsc -p .storybook` type-checks them. Stories read their props and mock data from args (Controls), and log callbacks, API requests and navigation as actions. [PR #60](https://github.com/ppanturat/financial-management-system/pull/60). | A |

[D23](#d23) follow-ups for A: all done (bucket, env vars, `lib/api.ts` FormData in [PR #29](https://github.com/ppanturat/financial-management-system/pull/29), api.md in [PR #31](https://github.com/ppanturat/financial-management-system/pull/31)). The full checklist is in docs/LOG.md, 2026-12-11, A.

## Proposed (waiting for A)
(none)

## Open
(none)

## Replaced
| ID | Decision | Owner |
| --- | --- | --- |
| <a id="d6"></a>D6 | invoices.quotation_id nullable and unique (one invoice per quotation). Replaced by [D22](#d22). | B |
