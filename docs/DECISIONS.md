# Decisions

Architecture and process decisions and their status. History is in docs/LOG.md.
Anyone can propose a decision in a pull request. A approves anything that changes a shared file (schema, auth, api.md, CLAUDE.md).
Status: Confirmed = agreed, build to it. Proposed = written up, waiting for A. Open = not decided yet.
Roles: A = Dear (lead), B = Risa, C = P.

## Confirmed (team meeting, 10 Dec)
| ID | Decision | Owner |
| --- | --- | --- |
| D1 | Backend: NestJS (TypeScript). | A |
| D2 | Task split as in CLAUDE.md, "Ownership". | All |
| D3 | Scope: all required features incl. PDF, email, LINE, realtime; dashboard optional. Online by the night of 13 Dec, buffer 14 Dec, hard deadline 15 Dec. | All |
| D4 | Line items in one document_items table. Numbers Q-/INV-/RC-YYYYMMDD-#### from document_counters inside a transaction. | A |
| D5 | created_by on every document; users see only their own; activity_logs carry doc_type and doc_id. | A |
| D6 | invoices.quotation_id nullable and unique (one invoice per quotation). | B |
| D7 | DRAFT and REJECTED can be edited, deleted and (re)submitted; APPROVED is locked. | A |
| D8 | An Admin may approve their own documents. activity_logs record both creator and approver. | A |
| D9 | Several receipts per invoice; non-rejected receipts cannot exceed the invoice total. | B |
| D10 | Realtime sends ids and status only; the frontend refetches through the API. | B |
| D11 | Notifications sent inline (awaited); failures logged, never fail the request; no job queue. Change proposed in D17. | A, B |
| D13 | LINE linking: one-time code sent to the LINE account; the webhook stores the LINE user id. | A |
| D14 | Two Vercel projects (frontend, backend), region sin1; Supabase Postgres in Singapore; Dockerfile still a deliverable. | A |
| D15 | Receipts: lock the invoice row (SELECT ... FOR UPDATE) in the transaction, then re-sum non-rejected receipts. Runs on receipt create, edit, and resubmit from REJECTED (a rejected receipt re-enters the sum). | B |
| D16 | Timestamps stored in UTC. Business dates (number prefix, counter day, default document dates) computed in Asia/Bangkok, because Vercel runs in UTC: a document created 00:00-06:59 Bangkok time would otherwise get yesterday's prefix. One shared helper. | A |

## Proposed (waiting for A)

### D12 Token storage. Needed before auth is built (Fri noon).
- Choice: access token in memory; refresh token in an httpOnly, Secure, SameSite=Lax cookie. A Next.js rewrite (frontend /api/* -> backend) makes the cookie first-party.
- Why: any injected script (XSS) can read localStorage. A cookie set by the backend directly would be third-party, because two *.vercel.app subdomains are different sites, and Safari blocks third-party cookies by default, so refresh would fail there.
- Changes: api.md auth routes (login stops returning refreshToken in the body; refresh and logout read the cookie), lib/api.ts base, cookie parsing in the backend.
- If not accepted: keep api.md as it is (tokens in localStorage).

### D17 Sending LINE and email (changes D11)
- Choice: the in-app notification row is written inside the transaction. After commit, LINE and email start in parallel, each with a timeout, and are passed to waitUntil from @vercel/functions, so the response does not wait. Failures are logged.
- Why: the spec asks for <300 ms, and an awaited SMTP send alone takes about 1-2 s. CLAUDE.md says to await because Vercel stops work after the response; waitUntil keeps the function running until the sends finish.
- Changes: D11 and the CLAUDE.md rule "Await sends before responding".
- If not accepted: await the sends in parallel with a timeout, and document submit/approve/reject as exempt from <300 ms.
- Check: on the first deploy, confirm an email still arrives after a submit, and that sends still finish when run in Docker.

### D18 Realtime channel: private (agreed; details for A)
- Topics per audience: user:<id> for a document's owner and admins for all admins. Replaces channel documents and ownerId in the payload.
- Our login is our own JWT, not Supabase Auth, so the backend issues a short-lived token that Supabase accepts (new endpoint, e.g. GET /realtime/token). RLS policies on realtime.messages limit each user to their own topic: the one exception to "RLS with no policies".
- For A to decide: rollout (private from the start, or public first and private once the main features work); check that our Supabase project gives a JWT secret to sign that token.
- Changes: api.md realtime section, the new endpoint, Supabase settings.

## Open
- D20 Notifications module owner. A's approval flow (Fri) must notify, but email and the in-app list are B's (Sat) and LINE is A's (Sat). Proposal: B owns the backend notifications module (dispatch, in-app rows, email); A calls notify(event) from the approval flow and adds the LINE sender inside it. On Fri, notify() only writes the in-app row.
