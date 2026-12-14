# Plan: who does what, and when

Goal: every required feature works on the live site by the night of 13 Dec. 14 Dec is the buffer. 15 Dec is the hard deadline.
- Tick an item when it is merged into `main`. Until someone has checked it on the live site, it also says "(merged, check online)".
- Decision IDs (D#) are in docs/DECISIONS.md.

## Team milestones
| When | Done means |
| --- | --- |
| Thu 10, night | Both apps deployed; the frontend calls backend `/health` |
| Fri 11, night | A real quotation goes from screen to database to approval on the live site |
| Sat 12, night | Quotation -> invoice -> receipt works end to end online (done, e2e test 12 Dec, [PR #50](https://github.com/ppanturat/financial-management-system/pull/50)) |
| Sun 13, night | All required features online. Stop adding features. |
| Mon 14 | Buffer: fix bugs, live link (no demo video: the spec accepts a live link). (Dashboard already done on 12 Dec, [D28](DECISIONS.md#d28), [PR #55](https://github.com/ppanturat/financial-management-system/pull/55).) |
| Tue 15 | Hard deadline |

## A: Dear (lead)
Owns: setup, schema and migrations, auth, users, approval flow, activity logs, quotations, app layout, LINE linking and sending, Swagger, Dockerfile, `.env.example`, deployment, and all shared files (CLAUDE.md).
- Thu 10
  - [x] Repo created, B and C invited, starter files pushed ([PR #3](https://github.com/ppanturat/financial-management-system/pull/3))
  - [x] Supabase project (Singapore), Vercel account
  - [x] Scaffold `frontend/` and `backend/`, Prisma schema, first migration, seed one admin (also the RLS migration) ([PR #3](https://github.com/ppanturat/financial-management-system/pull/3))
  - [x] Both apps deployed on Vercel, frontend calls backend `/health` (fms-backend, fms-frontend, sin1) ([PR #3](https://github.com/ppanturat/financial-management-system/pull/3); Vercel build fixes [PR #5](https://github.com/ppanturat/financial-management-system/pull/5), [PR #6](https://github.com/ppanturat/financial-management-system/pull/6))
  - [x] Decide [D12](DECISIONS.md#d12), [D17](DECISIONS.md#d17), [D18](DECISIONS.md#d18), [D20](DECISIONS.md#d20), [D21](DECISIONS.md#d21)
  - [x] Supabase: check JWT Keys for a usable shared secret ([D18](DECISIONS.md#d18)), note it for Sat (legacy shared secret exists, saved privately)
- Fri 11
  - [x] Login, refresh cookie, logout, roles, guards, `/api` rewrite ([D12](DECISIONS.md#d12)) (by noon) (done Thu 10, [PR #7](https://github.com/ppanturat/financial-management-system/pull/7))
  - [x] Stub `notify()` writing in-app rows only ([D20](DECISIONS.md#d20)) (morning) ([PR #15](https://github.com/ppanturat/financial-management-system/pull/15)) (checked online 12 Dec)
  - [x] App layout and navigation (by noon) ([PR #16](https://github.com/ppanturat/financial-management-system/pull/16)) (merged, check online)
  - [x] Admin user management (API [PR #28](https://github.com/ppanturat/financial-management-system/pull/28), screen [PR #30](https://github.com/ppanturat/financial-management-system/pull/30)) (merged, check online)
  - [x] Quotation create, edit, delete, submit, approve, reject, lock (the pattern B copies) (API PRs [#17](https://github.com/ppanturat/financial-management-system/pull/17), [#20](https://github.com/ppanturat/financial-management-system/pull/20), screens [PR #25](https://github.com/ppanturat/financial-management-system/pull/25)) (merged; create, submit and approve checked online 12 Dec; edit, delete and reject still to check)
  - [x] Activity logs written for every action (quotations, invoices, users and login; receipts in [PR #37](https://github.com/ppanturat/financial-management-system/pull/37)) (create, submit, approve and login checked online 12 Dec)
- Sat 12
  - [x] End-to-end test on the live site: quotation -> invoice -> receipt, caps, 403s, logs, notifications ([PR #50](https://github.com/ppanturat/financial-management-system/pull/50))
  - [x] LINE linking and LINE send on submit, approve, reject ([PR #44](https://github.com/ppanturat/financial-management-system/pull/44)) (checked online 12 Dec)
  - [x] Activity log page for admin, request logging middleware (`GET /activity-logs` and the admin page; middleware already in `main`) ([PR #38](https://github.com/ppanturat/financial-management-system/pull/38)) (API checked online 12 Dec)
  - [x] Private realtime: `/realtime/token`, RLS policies, turn off public access, backend broadcasts ([D18](DECISIONS.md#d18)) ([PR #41](https://github.com/ppanturat/financial-management-system/pull/41); A applies the migration and turns off public access in the dashboard)
  - [x] (Optional, spec 9) Dashboard: `GET /dashboard` and the dashboard page ([D28](DECISIONS.md#d28)), plus the header bell with unread badge and a UX review of every screen ([PR #55](https://github.com/ppanturat/financial-management-system/pull/55)) (merged, check online)
- Sun 13
  - [x] Permission and input validation check, response time check (<300 ms) (review and fixes in [PR #52](https://github.com/ppanturat/financial-management-system/pull/52); permissions and response time checked online 12 Dec in [PR #50](https://github.com/ppanturat/financial-management-system/pull/50): 403s ok, 50 to 185 ms when warm, 400 to 1,140 ms on a cold start)
  - [x] Swagger at `/docs`, Dockerfile, `.env.example` (Swagger in [PR #3](https://github.com/ppanturat/financial-management-system/pull/3), detail in [PR #65](https://github.com/ppanturat/financial-management-system/pull/65), live page fixed in [PR #67](https://github.com/ppanturat/financial-management-system/pull/67); Dockerfiles and `docker-compose.yml` in [PR #49](https://github.com/ppanturat/financial-management-system/pull/49))
  - [x] Approved documents keep their template ([D29](DECISIONS.md#d29), [PR #59](https://github.com/ppanturat/financial-management-system/pull/59))
  - [x] Null guard and spec type fixes ([PR #59](https://github.com/ppanturat/financial-management-system/pull/59))
  - [x] (Optional) Storybook, deployed ([D30](DECISIONS.md#d30), [PR #60](https://github.com/ppanturat/financial-management-system/pull/60))

## B: Risa
Owns: invoices, receipts, company settings and logo upload, email sending, in-app notifications, realtime, responsive UI.
- Thu 10
  - [x] Test that an email sent with waitUntil arrives after the response (proves [D17](DECISIONS.md#d17)) (checked online: email arrived; warm responses 50 to 185 ms, [PR #50](https://github.com/ppanturat/financial-management-system/pull/50))
- Fri 11
  - [x] Invoice API: create, list, detail, edit, delete, submit, approve, reject, from quotation with percent (PRs [#11](https://github.com/ppanturat/financial-management-system/pull/11), [#19](https://github.com/ppanturat/financial-management-system/pull/19), [#22](https://github.com/ppanturat/financial-management-system/pull/22)) (create from quotation, submit and approve checked online 12 Dec)
  - [x] Invoice screens: list, detail, create and edit form, from quotation ([PR #23](https://github.com/ppanturat/financial-management-system/pull/23)) (merged, check online)
  - [x] Company settings and logo upload (backend [PR #24](https://github.com/ppanturat/financial-management-system/pull/24), screen [PR #29](https://github.com/ppanturat/financial-management-system/pull/29)) (merged, check online)
- Sat 12
  - [x] Receipt API, payment rules ([D9](DECISIONS.md#d9), [D15](DECISIONS.md#d15)) ([PR #37](https://github.com/ppanturat/financial-management-system/pull/37)) (create, submit, approve and over-pay 409 checked online 12 Dec)
  - [x] Receipt screens ([PR #42](https://github.com/ppanturat/financial-management-system/pull/42)) (merged, check online)
  - [x] Email sending on submit, approve, reject (document summary) ([PR #40](https://github.com/ppanturat/financial-management-system/pull/40)) (checked online 12 Dec)
  - [x] In-app notifications list ([PR #43](https://github.com/ppanturat/financial-management-system/pull/43)) (merged, check online)
- Sun 13
  - [x] Realtime subscription in the frontend ([D18](DECISIONS.md#d18)) ([PR #45](https://github.com/ppanturat/financial-management-system/pull/45)) (merged, check online). If private is not working by noon, use the [D18](DECISIONS.md#d18) fallback.
  - [x] Responsive layout and clear error messages ([PR #48](https://github.com/ppanturat/financial-management-system/pull/48)) (merged, check online)

## C: P
Owns: PDF templates, LINE and email account setup, sample data, setup guide (README), testing. Works without Claude Code (docs/TEAM-WORKFLOW.md).
- Thu 10
  - [x] LINE Official Account + Messaging API channel, test message to own phone
  - [x] Email sender (Gmail app password) and test email
  - [x] Draft quotation PDF from docs/templates.md ([PR #21](https://github.com/ppanturat/financial-management-system/pull/21))
- Fri 11
  - [x] CI workflow on pull requests into `main` ([PR #14](https://github.com/ppanturat/financial-management-system/pull/14)) (not in the original plan)
  - [x] Quotation PDF with company settings ([PR #21](https://github.com/ppanturat/financial-management-system/pull/21)) (merged, check online)
- Sat 12
  - [x] Invoice and receipt PDFs ([PR #21](https://github.com/ppanturat/financial-management-system/pull/21)) (invoice and receipt PDFs checked online 12 Dec)
  - [x] Sample data seed: `npm run db:seed:sample` (3 users, 6 quotations, 5 invoices, 5 receipts in every status) and `db:seed:sample:reset` ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64))
  - [x] Setup guide (README): intro, local run steps, sample data, test accounts and troubleshooting added to A's infrastructure and Docker sections ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64))
  - [x] Test as User and as Admin, API: `npm run check:roles` runs 95 checks on permissions, status rules, totals, the invoice cap, notifications, logs and response time ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64)) (A's live test: [PR #50](https://github.com/ppanturat/financial-management-system/pull/50))
  - [X] Test as User and as Admin, screens: run [LIVE-CHECKS.md](LIVE-CHECKS.md) on the live site as each role, write PASS or FAIL in each row, and check the PDFs by hand (checklist by B, [PR #57](https://github.com/ppanturat/financial-management-system/pull/57)); Done, [PR #75](https://github.com/ppanturat/financial-management-system/pull/75)
  - [x] (Optional) per-company template editor ([D24](DECISIONS.md#d24)): admin page to set colour, titles, sections and terms, with a live PDF preview ([PR #56](https://github.com/ppanturat/financial-management-system/pull/56))
  - [x] Template editor fixes: no Thai or other non-Latin text in titles and terms ([D26](DECISIONS.md#d26)), `null` is a 400 except for `terms`, and the settings merge runs in one locked transaction ([PR #62](https://github.com/ppanturat/financial-management-system/pull/62))
  - [x] Docs checked against the code at [PR #61](https://github.com/ppanturat/financial-management-system/pull/61): routes, tables, environment variables, links and anchors, commands. Fixed the test commands, the route count and the open-item notes ([PR #66](https://github.com/ppanturat/financial-management-system/pull/66))
- Sun 13
  - [x] More detailed swagger docs: a summary and a description on all 44 routes, 401, 403, 404 and 400 answers listed, a how-to-log-in guide and tag descriptions on `/docs`, and a test that fails when a route is left undocumented ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65))
  - [x] Technical documentation (each endpoint does what, result of e2e test (?)): the test results part is `docs/test-results/latest.md`. Drafted by A, C to review: [TECHNICAL.md](TECHNICAL.md) ([PR #69](https://github.com/ppanturat/financial-management-system/pull/69), reviewed by B in [PR #70](https://github.com/ppanturat/financial-management-system/pull/70) and by C in [PR #75](https://github.com/ppanturat/financial-management-system/pull/75))
  - [x] Frontend test: 100 tests with Vitest and Testing Library (API client and token refresh, money and percent helpers, error messages, admin-only pages, the template editor, PDF rendering of all three documents), run by CI ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65))
  - [x] Test report: `npm run test:report` runs lint and all tests and writes `docs/test-results/latest.md` (overwritten) and `history.csv` (one line per run) ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65))
  - [x] Architecture/pipeline diagram. Drafted by A, C to review: [ARCHITECTURE.md](ARCHITECTURE.md) ([PR #69](https://github.com/ppanturat/financial-management-system/pull/69), reviewed by B in [PR #70](https://github.com/ppanturat/financial-management-system/pull/70) and by C in [PR #75](https://github.com/ppanturat/financial-management-system/pull/75))
- Mon 14
  - [ ] Live link checked (with everyone). No demo video: spec section 10 accepts a live link.

## Not doing unless everything is finished
Multi-language, payment gateway.

## Deliverables (spec section 10)
- [x] Source code, database schema ([PR #3](https://github.com/ppanturat/financial-management-system/pull/3); schema changes since are in docs/LOG.md)
- [x] Swagger / OpenAPI docs, served at `/docs` ([PR #3](https://github.com/ppanturat/financial-management-system/pull/3); detail by C in [PR #65](https://github.com/ppanturat/financial-management-system/pull/65); live page fixed in [PR #67](https://github.com/ppanturat/financial-management-system/pull/67))
- [x] Dockerfile, `.env.example` ([PR #49](https://github.com/ppanturat/financial-management-system/pull/49) Docker; [PR #3](https://github.com/ppanturat/financial-management-system/pull/3) `.env.example`)
- [x] Setup guide (README) ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64))
- Sample data and print templates:
  - [x] Print templates done: [templates.md](templates.md), [D24](DECISIONS.md#d24), [D29](DECISIONS.md#d29) (PDFs [PR #21](https://github.com/ppanturat/financial-management-system/pull/21), editor [PR #56](https://github.com/ppanturat/financial-management-system/pull/56), snapshots [PR #59](https://github.com/ppanturat/financial-management-system/pull/59))
  - [x] Sample data (C) (seed [PR #64](https://github.com/ppanturat/financial-management-system/pull/64))
- [ ] Demo video or live deployment link
