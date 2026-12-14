# Project log

What happened and why, so anyone can catch up. Newest first. Refer to decisions by ID (docs/DECISIONS.md).
- One entry per day, written by whoever opens the evening PR. Inside it, one section per person (A Dear, B Risa, C P) or Team.
- Each section has up to three parts: **Done**, **Problems and fixes**, **Next**. Leave out a part with nothing in it.
- One idea per bullet. Short plain sentences. Add the PR number and decision ID where they apply.
- Notes for another person go under Next and start with "For A:", "For B:" or "For C:".
- "(from git)" marks entries rebuilt later from the git history, not written on the day. PR numbers added to older bullets during the 11 Dec cleanup also come from git.

## 2026-12-14 (Mon)
### A (Dear)
**Done**
- Drafted the technical documentation (docs/TECHNICAL.md) and architecture diagrams (docs/ARCHITECTURE.md) for C, [PR #69](https://github.com/ppanturat/financial-management-system/pull/69). Also corrected the Swagger text for `POST /auth/login`: an inactive user gets 403 "Account disabled", not 401, as the code already did (text only, no behaviour change; the Swagger e2e test now checks the 403).
- Rechecked the whole repo as a new developer would ([PR #74](https://github.com/ppanturat/financial-management-system/pull/74)). Went through spec.md item by item: every required feature maps to a route, a screen and tests. Multi-language and payment gateways stay out, as planned. Then followed the README from a fresh clone, with a throwaway Postgres 17 in Docker instead of Supabase. The four setup problems it found are under Problems and fixes.
- `.env.example` (backend and frontend): compared both with every `process.env` read in the code. None was missing or unused. Each block now says Required or Optional. The variables only the dev scripts read (`BASE_URL`, `SAMPLE_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `REALTIME_LISTEN_API`) are listed, commented out, and `NEXT_OUTPUT` is marked Docker-only ([PR #74](https://github.com/ppanturat/financial-management-system/pull/74)).
- Docker: both images build and run on Node 22.24, on ports 3001 and 3000. Added an opt-in `migrate` service (Compose profile `tools`, `docker compose run --rm migrate`) that runs `db:migrate` and `db:seed`, so Docker alone is enough to set up. The README Docker steps now cover it, plus a `host.docker.internal` note for a database on your own computer. CI now builds the frontend image too, so a broken lock file fails the pull request ([PR #74](https://github.com/ppanturat/financial-management-system/pull/74)).
- Measured the live API against the spec's 300 ms target ([PR #74](https://github.com/ppanturat/financial-management-system/pull/74)): warm backend, 10 calls per route with an admin token, from my PC in Bangkok (network included). Median / p95: `/health` 63 / 102 ms, `/quotation` 74 / 91 ms, `/invoice` 74 / 97 ms, `/receipt` 70 / 88 ms, `/dashboard` 71 / 143 ms. The first cold call took 2.7 s, and a warm login takes about 0.45 s because of bcrypt (12 rounds); both are expected. No code changed for this. The note is in [TECHNICAL.md](TECHNICAL.md#performance).
- Checked every link in the docs (17 Markdown files, 514 links): every file and `#anchor` exists, every PR link points to the PR its text names, and the live URLs answer. Linked the four references that were plain text: two decision IDs in the README docs table, and a PR number and a decision ID earlier in this log ([PR #74](https://github.com/ppanturat/financial-management-system/pull/74)).
- Final recheck from a new clone of the branch, following the updated README ([PR #74](https://github.com/ppanturat/financial-management-system/pull/74)):
  - `npm ci` in both apps, migrate, seed and sample seed all work. The four test accounts log in through `/api` (200), and the role check passes 95/95.
  - Backend lint, 621 unit and 210 e2e tests, frontend lint and 110 tests, both builds and `build-storybook` pass. The clone stays clean (no lock change).
  - Docker: `migrate` on an empty database, the sample seed, `docker compose up --build` (migrate is not started), login through the frontend container, and the role check 95/95 against the container.

**Problems and fixes**
- Fixed Storybook getting stuck on "Loading..." after a few fast clicks: a "Loading" story's mock session refresh never answered, and `lib/api.ts` shares one refresh between callers, so every later story waited on it. The mock API now ends the old story's unanswered requests before the next story starts (Storybook mocks only, no app change), [PR #71](https://github.com/ppanturat/financial-management-system/pull/71).
- Fixed two Storybook App pages stories that looked broken: the start and logged-in page stories now show a note saying what the real app does (waits for the session, or goes to /dashboard or /login), and "Admin page, opened by an admin" highlights Users in the menu instead of Dashboard ([PR #73](https://github.com/ppanturat/financial-management-system/pull/73)).
- Setup problems from the fresh-clone recheck, all fixed in [PR #74](https://github.com/ppanturat/financial-management-system/pull/74):
  - The README test accounts failed with 401. `.env.example` set `SEED_SAMPLE_PASSWORD=change-me-sample-password`, so the sample users never got `Sample-Pass-123`. It is now commented out, so the default applies.
  - `npm run check:roles` failed for the same reason: it read only `SAMPLE_PASSWORD`, not `backend/.env`. Changed it to load `backend/.env` (built-in `process.loadEnvFile`, no package) and fall back to `SEED_SAMPLE_PASSWORD`, then `Sample-Pass-123`.
  - The README said `npm install`. On Windows that rewrites `frontend/package-lock.json` without the `@emnapi/*` entries, and the frontend Docker image then fails at `npm ci` (the same problem as commit 26f22fe). The root README (setup and Storybook steps), backend/README.md, frontend/README.md and CLAUDE.md now say `npm ci`. The troubleshooting row shows how to regenerate the lock on Linux; checked that it gives back the committed lock exactly.
  - The README said Node 20.9 works, but the Nest CLI and jsdom need 22.22.3+ (or 24.15+). Corrected the README and added `.nvmrc` (22). I left `engines` out of package.json on purpose: Vercel reads it to choose the Node version (the backend project runs 26.x), so it would change the deploy.

**Next**
- For B: Please check TECHNICAL.md and ARCHITECTURE.md, especially the parts you built (notifications, realtime, invoice and receipt caps), and correct anything wrong. (done, see B below)
- For C: Please review TECHNICAL.md and ARCHITECTURE.md, correct anything wrong and add what's missing. Then run LIVE-CHECKS.md on the live site. (done, see C below)

### B (Risa)
**Done**
- Checked TECHNICAL.md and ARCHITECTURE.md against the code, fixed 5 points and added the pipeline and quotation-to-receipt diagrams ([PR #70](https://github.com/ppanturat/financial-management-system/pull/70)).
- Ran `npm run test:report` on main after [PR #70](https://github.com/ppanturat/financial-management-system/pull/70) (`0a5c8b0`): lint clean, 621 unit, 210 e2e and 110 frontend tests, all green. Results in [test-results/latest.md](test-results/latest.md). The role check was not run (it needs a local database with sample data).

**Problems and fixes**
- Fixed a new invoice, quotation or receipt form keeping the last one's values and saved ID, so saving could overwrite the earlier draft (LIVE-CHECKS item 7). The forms now reset when you leave the page. Checked new invoices and quotations on the live site, [PR #76](https://github.com/ppanturat/financial-management-system/pull/76).

### C (P)
**Done**
- Reviewed TECHNICAL.md and ARCHITECTURE.md on main after [PR #73](https://github.com/ppanturat/financial-management-system/pull/73) against the code and schema (versions, token lifetimes and cookie, refresh and rotation, 5 s send timeout, `sin1`, ER keys and columns, status moves, realtime refetch). Nothing was wrong.
- Added what was missing to TECHNICAL.md: the template editor rules (Latin-only text, `null` is 400, `PATCH` merge under a row lock) and a pointer to `test-results/latest.md`, [PR #75](https://github.com/ppanturat/financial-management-system/pull/75).
- Wrote a plain-language version of the technical documentation with three diagrams (architecture, status, delivery pipeline) and the latest test results (621 unit, 210 e2e, 110 frontend, all green).
- Ran LIVE-CHECKS.md: every items passed. [PR #75](https://github.com/ppanturat/financial-management-system/pull/75).

**Problems**
- Check notes in docs/LIVE-CHECKS.md item 7 and item 12. [PR #75](https://github.com/ppanturat/financial-management-system/pull/75).

## 2026-12-13 (Sun)
### A (Dear)
**Done**
- Confirmed the live `template_config` migration from [PR #56](https://github.com/ppanturat/financial-management-system/pull/56) was applied, so Company settings works on the live site.
- Live check passed: Print template, Company settings, a full quotation → invoice → receipt flow, the 3 PDFs, and User scoping.
- Reviewed main ([PR #56](https://github.com/ppanturat/financial-management-system/pull/56) first, then the rest of the backend and frontend). The review found no high-severity bugs.
- Fixed the null guard: `PATCH /settings/company` with `templateConfig: null` now answers 400 instead of 500 ([PR #59](https://github.com/ppanturat/financial-management-system/pull/59)).
- Fixed the type errors in the spec files (missing `RealtimeService` import, one cast), so the backend type-check passes ([PR #59](https://github.com/ppanturat/financial-management-system/pull/59)).
- Approved documents now keep their template, after B and C agreed ([D29](DECISIONS.md#d29), [PR #59](https://github.com/ppanturat/financial-management-system/pull/59)):
  - New nullable `template_snapshot` (jsonb) on quotations, invoices and receipts. Migration `20261213120000_template_snapshot` also backfills every document that is already APPROVED with today's template.
  - Approve saves a complete copy of the company template in the same transaction as the status change. Submit and reject do not touch it.
  - Single-document responses return `templateSnapshot`; lists do not. The PDFs use it when it is there, otherwise the current template.
  - Rewrote [D24](DECISIONS.md#d24) to describe what was built, and updated schema.md and api.md.
- Ran `npm run db:migrate` for [PR #59](https://github.com/ppanturat/financial-management-system/pull/59) on the live DB.
- Ticked "Source code, database schema" and "Dockerfile, `.env.example`" in PLAN.md Deliverables. The setup guide stays open.
- Docs brought up to date with main: Storybook (live link, Controls, Actions), the 3rd Vercel project and main-only deploys ([D14](DECISIONS.md#d14)), template snapshots in templates.md, CLAUDE.md, frontend/README.md, and the Swagger and print-template deliverables in PLAN.md ([PR #61](https://github.com/ppanturat/financial-management-system/pull/61)).
- Storybook added to the frontend for our shared components, every screen and the 3 PDFs ([D30](DECISIONS.md#d30), [PR #60](https://github.com/ppanturat/financial-management-system/pull/60)). It is deployed from main as a 3rd Vercel project, fms-storybook, at https://fms-storybook.vercel.app. The screens run on mock data through a fake `/api/*`, so stories never call the backend. `npm run build` does not include it.
  - The PDF stories show the quotation, invoice and receipt in the PDF viewer: DRAFT (watermark) and APPROVED, with and without a `templateSnapshot`, with the default and a custom template.
  - Every story is interactive. The Controls panel sets the props and the mock data (role, status, loading, error or empty, amounts, text, PDF template options, snapshot or current template), and the screen reloads with it. The Actions panel logs every callback, mock API request, link click and router push or replace, with its URL.
- Fixed the blank Swagger page on Vercel: the function bundle has no swagger-ui-dist static files, so `/docs/swagger-ui-bundle.js` and `swagger-ui.css` gave 404. `backend/src/docs/swagger.ts` now loads the CSS and JS from jsDelivr, pinned to the installed swagger-ui-dist 5.35.0; Nest still serves `swagger-ui-init.js` and `/docs-json`. A new e2e test checks the CDN URLs match the installed version ([PR #67](https://github.com/ppanturat/financial-management-system/pull/67)).
- Final recheck and polish ([PR #68](https://github.com/ppanturat/financial-management-system/pull/68)):
  - Confirmed the live Swagger page renders: all 12 tags load and the browser console shows no errors.
  - Swagger: every 4xx answer now shows the error body `{ statusCode, message, error }` from one shared `ErrorResponse` schema, added by `createSwaggerDocument()` in `backend/src/docs/swagger.ts`. I added the missing answers: 401 on login and refresh, 204 on logout, 403, 404 and 409 on `POST /invoice/from-quotation/:quotationId`, and 403 on `GET /quotation|invoice|receipt/:id`. Most DTO fields now have an example.
  - Swagger said "404 if it is not yours" on `GET /<doc>/:id` and "404 ... not visible to you" in the intro, but the code and api.md answer 403. Fixed the text. It also said totals sent by the client are "ignored", but they are refused with 400, so I fixed that too (CLAUDE.md as well).
  - `PATCH /users/:id` now revokes all of the user's refresh tokens when their role changes, the same as deactivate and a password change, so a demoted admin is signed out. api.md and Swagger say so. Tests: 2 unit and 1 e2e.
  - New e2e tests: `backend/test/quotation.e2e-spec.ts` (23: create, list scoping, edit and delete rules, submit, approve, reject, 409s, two admins at once) and `backend/test/users.e2e-spec.ts` (4: a User gets 403 on Admin routes, demoting revokes tokens, an admin cannot change their own role). `swagger.e2e-spec.ts` now also fails when an error answer has no body schema.
  - Small cleanups: `backend/README.md` was the Nest starter text, now a short command list; removed a stale TODO in `status-badge.tsx`; added the missing PR links in PLAN.md from git (#3, #5, #6, #7, #21, #56, #59, #65, #67).
  - Docs writing pass: the README now has the Storybook link, a tech stack table, prerequisites with versions, the project structure, a docs table, a separate Deploy section and more troubleshooting (database timeout, port in use, `npm ci` lock mismatch). Reworded api.md (a "Words used here" list, the from-quotation and `templateConfig` rules as bullets), schema.md (PK, FK, RLS, `timestamptz` explained), CLAUDE.md, templates.md, TEAM-WORKFLOW.md, the LIVE-CHECKS intro, [D30](DECISIONS.md#d30), frontend/README.md and the Swagger descriptions. Facts and decision IDs are unchanged.
  - Checked: backend lint, unit and e2e tests, and build pass; frontend lint, tests and build pass.

**Next**
- For B: changed the invoice and receipt approve steps (`transition()` in `invoice.service.ts` and `receipt.service.ts` now read the company template and save the snapshot). For receipts, the mapper and DTO are split: `toReceiptListItem` / `ReceiptListItemResponse` for `GET /receipt`, and `toReceipt` / `ReceiptResponse` (with `templateSnapshot`) for the single receipt ([PR #59](https://github.com/ppanturat/financial-management-system/pull/59)).
- For C: titles and terms accept any script, but Thai prints as empty boxes in Poppins ([D26](DECISIONS.md#d26)). Please refuse non-Latin text there, or warn in the editor. (done, see C below, [PR #62](https://github.com/ppanturat/financial-management-system/pull/62))
- For C: `accentColor: null`, a toggle set to `null` or `titles.x: null` quietly resets that field to its default. api.md says only `terms` may be null, so please make those a 400. (done, see C below, [PR #62](https://github.com/ppanturat/financial-management-system/pull/62))
- For C: `PATCH` reads the stored template, merges and writes it back outside a transaction, so two admins saving at once lose one change. Please do it in one transaction (or lock the row). (done, see C below, [PR #62](https://github.com/ppanturat/financial-management-system/pull/62))
- For C: [PR #56](https://github.com/ppanturat/financial-management-system/pull/56) edited my `schema.prisma`, `docs/schema.md` and `docs/api.md`. That's fine, just tell me next time. [PR #59](https://github.com/ppanturat/financial-management-system/pull/59) also changed `pdf-context.tsx`, `pdf/types.ts`, one line in each of the 3 PDFs, and the note at the top of the template editor.
- For A (later): a role change does not revoke the user's sessions, so a demoted admin keeps ADMIN rights until the access token expires (up to 15 min). Revoke their refresh tokens on a role change, as on deactivate. (done, [PR #68](https://github.com/ppanturat/financial-management-system/pull/68))
- For B and C: every screen has Storybook stories now, including yours. Please check yours later (`npm run storybook` in `frontend`) and fix anything that looks wrong.

### B (Risa)
**Done**
- Did A's UX notes: quotation link on invoice detail, invoice link on receipt detail, "Upload logo" is now secondary, and a fully invoiced quotation shows its lines and "Back to quotation" instead of a disabled form ([PR #57](https://github.com/ppanturat/financial-management-system/pull/57)).
- Dashboard colours: "Invoiced" is forest and "Received" is lavender, on the tiles and the chart ([PR #57](https://github.com/ppanturat/financial-management-system/pull/57)).
- App logo (mascot © Nudaeng, used with permission) in the sidebar, on Sign in and as the tab icon ([PR #57](https://github.com/ppanturat/financial-management-system/pull/57)).
- New [LIVE-CHECKS.md](LIVE-CHECKS.md): what to test on the live site ([PR #57](https://github.com/ppanturat/financial-management-system/pull/57)).
- No demo video: spec section 10 accepts a demo video or a live deployment link, and the live link exists.

**Next**
- For C: please run [LIVE-CHECKS.md](LIVE-CHECKS.md), fill in Result and Notes, and include the file in one of your PRs.
- For A: I changed your `dashboard-screen.tsx` (colours), `app-shell.tsx` and `login/page.tsx` (logo), added `app/icon.png` and removed `app/favicon.ico` ([PR #57](https://github.com/ppanturat/financial-management-system/pull/57)). (seen in A's review, 13 Dec)
- For A: retry buttons are left as they are, so no change is needed on your quotation detail. (noted)
- For A: has `npm run db:migrate` been run for [PR #56](https://github.com/ppanturat/financial-management-system/pull/56)? Company settings needs it. (done, see A 13 Dec)

### C (P)
**Done**
- Backend part of the template editor fixes ([PR #63](https://github.com/ppanturat/financial-management-system/pull/63)): [PR #62](https://github.com/ppanturat/financial-management-system/pull/62) was merged without its backend files, so on main the editor refused Thai text but the API still accepted it, `null` was still reset quietly, and the settings save was still not locked. This PR adds them: `backend/src/settings/settings.service.ts`, `template-config.ts`, `dto/template-config.dto.ts`, `template-config.spec.ts` and `backend/test/settings.e2e-spec.ts` (what the fixes do is under "Template editor fixes" below). Backend at 619 unit and 170 e2e tests passing.
- Per-company print template editor ([D24](DECISIONS.md#d24), [PR #56](https://github.com/ppanturat/financial-management-system/pull/56)):
  - New admin page `/settings/template` (in the nav as "Print template"). It sets the accent colour, the three document titles, four on/off sections (logo, bank details, notes, signature lines) and an optional Terms block. A live PDF preview shows a sample quotation, invoice or receipt as you type. Save sends only what changed. Reset to defaults fills the form and waits for Save.
  - The colour must keep white text readable (contrast 4.5:1 or more), so a pale colour is refused. The DRAFT watermark always stays.
  - The settings apply to every document, also ones already approved (changed later the same day by [D29](DECISIONS.md#d29): approved documents keep their template).
  - Stored in `company_settings.template_config` (jsonb, default `{}`, which prints the built-in look). Migration `20261212120000_template_config`.
  - `GET /settings/company` now returns `templateConfig` complete (defaults fill any gap). `PATCH` takes a partial `templateConfig` and merges it with the stored one; `terms: null` or `""` removes the terms. Bad values give 400. api.md and schema.md updated.
  - The three PDFs read the template through `frontend/components/pdf/pdf-context.tsx`. The defaults and the resolver exist in the backend (`settings/template-config.ts`) and the frontend (`pdf/template-config.ts`), so keep both in step.
  - Tests: 9 new unit tests and 12 new e2e tests (colour, titles, terms, unknown keys, merge, admin only). Backend now at 580 unit and 157 e2e passing. The editor was also rendered with default, custom, minimal and invalid settings.
- Template editor fixes asked by A ([PR #62](https://github.com/ppanturat/financial-management-system/pull/62)):
  - Titles and terms refuse Thai, other non-Latin scripts and emoji, because Poppins prints them as empty boxes ([D26](DECISIONS.md#d26)). The backend answers 400 and the editor shows the same message under the field before saving. English letters with accents, numbers and common symbols are fine, and so are (c), (r) and TM. The whole Thai block is refused, also the baht sign.
  - `null` is a 400 for `accentColor`, the four toggles, `titles` and each title. Only `terms` may be `null` (it removes the terms). Before, these quietly reset to the default.
  - `PATCH /settings/company` with a `templateConfig` now reads, merges and writes in one transaction with the settings row locked (`SELECT ... FOR UPDATE`), so two admins saving at the same time both keep their change. A patch without `templateConfig` does not open a transaction.
  - Tests: 12 new unit tests and 12 new e2e tests (Thai, baht sign, emoji, nulls, lock order, missing row, accented Latin accepted).
- Changes in A's files ([PR #62](https://github.com/ppanturat/financial-management-system/pull/62)): `docs/api.md` (the 400 rules under `templateConfig`). In [PR #56](https://github.com/ppanturat/financial-management-system/pull/56) I also edited `backend/prisma/schema.prisma`, `docs/schema.md` and `docs/api.md`, and A changed `pdf-context.tsx`, `pdf/types.ts` and the editor note in [PR #58](https://github.com/ppanturat/financial-management-system/pull/58). From now on every change to a shared file is listed here.
- Sample data seed ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64)): `npm run db:seed:sample` makes three users (`somying@sample.example` Admin, `somchai@sample.example` and `malee@sample.example` Users, password from `SEED_SAMPLE_PASSWORD`, default `Sample-Pass-123`), a company profile if it is still empty, and 6 quotations, 5 invoices and 5 receipts in every status, with activity logs and notifications. It uses the real number, totals and date helpers, so the data follows the rules: one quotation is split into 40% and 60% invoices ([D22](DECISIONS.md#d22)), one invoice has four receipts that add up exactly ([D9](DECISIONS.md#d9)), and each receipt belongs to its invoice's owner ([D25](DECISIONS.md#d25)). Running it twice does nothing. `npm run db:seed:sample:reset` removes only the sample users' documents and makes them again. Checked on a local Postgres 16 with all migrations.
- README setup guide ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64)): wrote the intro and live links, local run steps with the check commands, sample data, test accounts and troubleshooting in the marked places. A's infrastructure and Docker sections are unchanged; I only added the `SEED_SAMPLE_PASSWORD` row to the backend variable table.
- Role check, `backend/scripts/role-check.mjs`, run with `npm run check:roles` ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64)): signs in as an Admin and two Users and runs 95 checks. It covers login and tokens, what a User may not do, own documents only, totals and validation, the approval flow, reject, edit, resubmit and delete, the invoice cap ([D22](DECISIONS.md#d22)), notifications, activity logs, user management, company settings, the print template ([D24](DECISIONS.md#d24)) and response time. Result on a local Postgres with the sample data: 95 passed, 0 failed, 0 skipped. It creates documents named "Role Check Co.", so run it on a test or demo database only.
- Changes in A's files ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64)): `backend/package.json` (scripts `db:seed:sample`, `db:seed:sample:reset`, `check:roles`), `backend/.env.example` (`SEED_SAMPLE_PASSWORD`) and `README.md` (only the places marked for C).
- Test report ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65)): `npm run test:report` (in `backend/` or `frontend/`; script in `test/test-report.mjs`) runs backend lint, unit tests and e2e tests, frontend lint and tests, and with `--roles` the role check. It overwrites `docs/test-results/latest.md` (a table per check, tests per file, the slowest tests, failures) and adds one line to `docs/test-results/history.csv` (date, commit, branch, counts, lint, failures). `--only=backend` or `--only=frontend` runs one side.
  - First run: backend lint ok, 580 unit, 167 e2e, frontend lint ok, 100 frontend tests, role check 95 of 95, no failures.
- Frontend tests ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65)): Vitest, Testing Library and jsdom, `npm test` in `frontend/`. 100 tests in 12 files: the API client (token refresh, status 0), money, percent share and invoice estimate helpers, date and money formats, status badge, error messages and banner, admin-only pages, the template editor (what it sends, validation, errors) and PDF rendering (all three documents, four template settings, one A4 page each). CI now runs them.
- Swagger docs ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65)), on top of A's tags and response types:
  - All 44 routes have a summary and a description (rules, who may call it, what happens next). The LINE webhook stays hidden.
  - Every route that needs a login lists 401, Admin routes 403, routes with an `:id` 404, and routes with a body or query 400.
  - The page at `/docs` now opens with how to log in and Authorize, the roles, the status flow and the conventions (money strings, dates, paging, error shape). Every tag has a description, and the token is kept after a reload. The setup lives in `backend/src/docs/swagger.ts`.
  - New e2e test `backend/test/swagger.e2e-spec.ts` (10 tests): it fails if a route has no summary or misses its error answers, so the docs cannot fall behind.
  - Checked in the browser against a running backend: 44 operations, all with a summary.
- CI now runs the tests for both apps, and the backend e2e tests too ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65)).
- Changes in A's and B's files ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65)): `backend/src/main.ts` (the Swagger setup moved to `docs/swagger.ts`, same behaviour plus options), only decorators added in every `*.controller.ts` (no logic), `backend/package.json` and `frontend/package.json` (`test:report`, and for the frontend `test`, `test:watch` and the test libraries), `README.md` (check table).
- Docs checked against the code at [PR #61](https://github.com/ppanturat/financial-management-system/pull/61) ([PR #66](https://github.com/ppanturat/financial-management-system/pull/66)): every route (44 in Swagger, the LINE webhook is hidden) is in api.md, every table and column in schema.md, every environment variable in `.env.example` and the README tables, and every decision link has its anchor. Fixed: CLAUDE.md and TEAM-WORKFLOW now list the frontend tests and `npm run test:report`; the README check table links [LIVE-CHECKS.md](LIVE-CHECKS.md); the swagger PLAN item said 43 routes, it is 44.
- Changes in A's files ([PR #66](https://github.com/ppanturat/financial-management-system/pull/66)): `CLAUDE.md` (Test line), `docs/TEAM-WORKFLOW.md` (step 1), `README.md` (check table row).

**Problems and fixes**
- Problem: after [PR #54](https://github.com/ppanturat/financial-management-system/pull/54) changed `describeError` (it now returns `retry` and says "Go back to the list" only for a document that was not found), five of my frontend tests failed, and jsdom has no `scrollIntoView`, which `ErrorBanner` calls. Fix: the tests follow the new behaviour and `frontend/test/setup.ts` adds an empty `scrollIntoView`.
- Problem: `npm install vitest` crashed npm 10 ("Cannot read properties of null (reading 'edgesOut')") on the peer dependencies. Fix: installed with `--legacy-peer-deps`. No package was removed or changed in `package-lock.json`, and a plain `npm ci` works. Use `npm ci` to install.
- Problem: a pale accent colour would make white table headers unreadable. Fix: the backend refuses a colour below 4.5:1 contrast, and the editor shows the same message before saving.

**Next**
- For A: please review the schema change ([PR #56](https://github.com/ppanturat/financial-management-system/pull/56)): one column `template_config` on `company_settings` (`schema.prisma`, new migration, one row in `docs/schema.md`, one bullet in `docs/api.md`). After merging, run `npm run db:migrate`. Existing rows keep printing as before. (done: reviewed and migrated, see A 13 Dec)
- For B: I changed three of your files, all small ([PR #56](https://github.com/ppanturat/financial-management-system/pull/56)):
  - `frontend/lib/settings-api.ts`: `templateConfig` added to `CompanySettingsFull` and to `CompanySettingsPatch`.
  - `frontend/components/settings/company-form.tsx`: `FieldKey` now leaves out `templateConfig` (one line), so the Company form does not touch it.
  - `frontend/components/nav-items.ts`: new "Print template" link for admins.
  - Please check the Company settings page still works as before.
- For A: please look at my edits to your files ([PR #64](https://github.com/ppanturat/financial-management-system/pull/64)): the three scripts in `backend/package.json`, the new line in `backend/.env.example` and the C parts of `README.md`.
- For B: the invoice made from a quotation has the line "40.00% of quotation <number>", but [D22](DECISIONS.md#d22) says "N%". It is only the text, so it is optional.
- For all: after merging the seed, any developer can run `npm run db:seed:sample` on a test database to get the same demo data. Do not run it on the real database.
- For A: please review the Swagger changes ([PR #65](https://github.com/ppanturat/financial-management-system/pull/65)): `backend/src/main.ts` and the new `backend/src/docs/swagger.ts`, and the decorators in every controller. Also `.github/workflows/ci.yml` (CI now runs `npm test` for the frontend and `npm run test:e2e` for the backend).
- For B: the frontend has tests now (`npm test` in `frontend/`). If you change `error-banner.tsx`, `lib/api.ts` or a helper in `lib/`, run it. A new backend route needs a summary and its error answers, or `swagger.e2e-spec.ts` fails.
- For all: run `npm run test:report -- --roles` (with a backend running on sample data) before the demo and commit `docs/test-results/`, so the report shows the latest numbers.
- For C: still open are the technical documentation, the architecture diagram and clicking through the screens as User and as Admin.
- For A: please review my edits to your files, as you asked ([PR #62](https://github.com/ppanturat/financial-management-system/pull/62), [PR #63](https://github.com/ppanturat/financial-management-system/pull/63) and [PR #66](https://github.com/ppanturat/financial-management-system/pull/66)): `docs/api.md` (the 400 rules for `templateConfig`), `CLAUDE.md` (Test line), `docs/TEAM-WORKFLOW.md` (step 1), `README.md` (one table row). In the backend I only touched `settings.service.ts`, `template-config.ts` and its DTO. Please also check the PATCH lock in `settings.service.ts` (`SELECT ... FOR UPDATE`).

## 2026-12-12 (Sat)
### A (Dear)
**Done**
- Activity logs: `GET /activity-logs` (admin only), with filters for doc type, document, user and Bangkok dates ([D16](DECISIONS.md#d16)), and `docNumber` looked up for quotations, invoices and receipts (null once deleted). The admin page shows a table with filters. Response shape is in api.md. Checked that every create, update, delete, submit, approve and reject on quotations and invoices writes a log row: no gaps ([PR #38](https://github.com/ppanturat/financial-management-system/pull/38)).
- Confirmed [D25](DECISIONS.md#d25) ([PR #39](https://github.com/ppanturat/financial-management-system/pull/39)).
- Realtime backend ([D18](DECISIONS.md#d18), [PR #41](https://github.com/ppanturat/financial-management-system/pull/41)):
  - `GET /realtime/token`: HS256 Supabase token, 1 hour, with `app_role`.
  - `RealtimeService.broadcast` sends `changed` to `user:<owner>` and `admins` (private, REST, 5 s timeout, never throws). It runs after commit on every create, update, delete and status move of quotations, invoices and receipts.
  - Delete sends `DELETED`. api.md updated.
  - RLS migration on `realtime.messages` (select only).
  - Dev script: `npm run realtime:listen -- <email> <password>`.
  - Added `SUPABASE_JWT_SECRET` and `SUPABASE_PUBLISHABLE_KEY` (dev script only) to `backend/.env.example`.
- LINE ([D13](DECISIONS.md#d13), [D20](DECISIONS.md#d20), [PR #44](https://github.com/ppanturat/financial-management-system/pull/44)):
  - `sendLine` pushes to one user or multicasts to several. It throws on a non-2xx.
  - New `line` module: `POST /line/link-code` (6-character code, 10 min, returns `{ code, expiresAt, addFriendUrl }`).
  - `POST /line/webhook`: no login, HMAC-SHA256 signature over the raw body, 401 if bad, otherwise 200. A matching code saves the LINE user id and replies "Linked".
  - `DELETE /line/link`.
  - `rawBody` on in `main.ts`.
  - New Profile page (`/settings/profile`, in the nav for everyone). Its "LINE notifications" card checks `/auth/me` every 3 s while a code is shown.
  - api.md "LINE" updated.
  - Added `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN` and `LINE_ADD_FRIEND_URL` to `backend/.env.example`.
- Filled `sendLine(lineUserIds, message)` in `backend/src/notifications/line.ts`, as B asked ([PR #44](https://github.com/ppanturat/financial-management-system/pull/44)).
- Reviewed the new response shapes under Notifications in docs/api.md, as B asked: OK ([PR #44](https://github.com/ppanturat/financial-management-system/pull/44)).
- Set the SMTP variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL`) in the Vercel backend project, as B asked ([D17](DECISIONS.md#d17)) (in Vercel, no PR).
- Added `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the fms-frontend Vercel project, as B asked ([D18](DECISIONS.md#d18)) (in Vercel, no PR).
- Gave the admin accounts real email addresses, as B asked (no PR).
- Checked that `receipt.service.ts` writes an activity log row on every create, update, delete, submit, approve and reject, as B asked, and ticked the PLAN item ([PR #37](https://github.com/ppanturat/financial-management-system/pull/37)).
- Docker (spec section 10; the live site stays on Vercel, [D14](DECISIONS.md#d14)) ([PR #49](https://github.com/ppanturat/financial-management-system/pull/49)):
  - `backend/Dockerfile` and `frontend/Dockerfile`: multi-stage, node:22-alpine, non-root.
  - `docker-compose.yml` at the root. The database stays on Supabase, and migrations are not run on start.
  - The frontend uses Next.js standalone output only when `NEXT_OUTPUT=standalone`, which only the Dockerfile sets, so the Vercel build is unchanged.
  - New root `README.md` with a "Run with Docker" section. C adds the setup guide above it.
  - The CI Docker build check now runs, because `backend/Dockerfile` exists.
- Realtime live: migration applied, public access off, SUPABASE_JWT_SECRET in Vercel.
- LINE live: Vercel variables set, webhook URL set and Use webhook on.
- End-to-end test on the live backend with one admin and one USER: 43 of 43 checks passed, no code changed ([PR #50](https://github.com/ppanturat/financial-management-system/pull/50)).
  - Pass: health, login for both roles.
  - Pass: quotation create (10,000 + 7% VAT = 10,700), submit, approve.
  - Pass: invoices for 40% (4,000 / 4,280) and 60% (6,000 / 6,420) from it. The quotation then shows 0.00 left.
  - Pass: a third invoice, even at 1%, gives 409 ([D22](DECISIONS.md#d22)).
  - Pass: both invoices submitted and approved.
  - Pass: receipt of 2,000 on invoice 1, submitted and approved. The invoice shows 2,000.00 paid and 2,280.00 left.
  - Pass: over-paying by 0.01 gives 409 ([D9](DECISIONS.md#d9)).
  - Pass: USER gets 403 on `/users` and `/activity-logs`.
  - Pass: activity logs have exactly one CREATE, SUBMIT and APPROVE for each document, and LOGIN rows for both users.
  - Pass: notifications: USER has 4 "approved" rows, admin has 4 "submitted" rows.
  - Pass: email ok, LINE ok, invoice PDF ok (checked by hand). Receipt PDF checked later, see below.
  - Warning: response time. The first calls after a cold start took 400 to 1,140 ms (login was the slowest). After that, every call took 50 to 185 ms (median 103 ms).
  - Test data has "E2E 12 Dec" in the customer name: Q-20261212-0007, INV-20261212-0004, INV-20261212-0005, RC-20261212-0003.
- README setup guide for the infrastructure, above "Run with Docker": every backend and frontend env var (what it is, where to get it, secret or not), Supabase (migrations, `company-assets` bucket, realtime public access off), LINE (keys, webhook, auto-response off), Vercel (two projects in sin1, which vars go where, redeploy) and local dev (hotspot, `BACKEND_URL`) ([PR #51](https://github.com/ppanturat/financial-management-system/pull/51)).
- Permission and validation review (spec section 8) ([PR #52](https://github.com/ppanturat/financial-management-system/pull/52)). Guards, DTOs, the global ValidationPipe, amount, percent and date rules, response shapes and owner checks were already right. Two gaps fixed with tests: a route-access test now checks every route against api.md (only login, refresh, health and the LINE webhook are public), and the LINE webhook now ignores a signed body of an unexpected shape instead of answering 500. api.md now states the percent range (above 0 to 100) and that a unit price of 0 is allowed.
- Dashboard (spec section 9), brought forward because A's required work is done ([D28](DECISIONS.md#d28), [PR #55](https://github.com/ppanturat/financial-management-system/pull/55)). Read-only `GET /dashboard` for any logged-in user (admin: all documents, USER: their own): counts by status, pending approvals, approved invoiced and received this Bangkok month ([D16](DECISIONS.md#d16)), `unpaidBalance` (shown as "Unpaid balance"), the last 6 months, and for admins the 5 oldest submitted documents (null for a USER). Sums run in the database. The page shows stat tiles, a status table, a CSS bar chart, the admin waiting list and a "Latest notifications" card (5 newest; opening one marks it read), and reloads on realtime changes. Checked against the dev database. No schema change; api.md has a new "Dashboard" section.
- Notifications bell, as B asked ([PR #55](https://github.com/ppanturat/financial-management-system/pull/55)): top right of every page (desktop and mobile), red count badge (9+ above 9), `aria-label` "Notifications, N unread", links to `/notifications`. The mobile More tab gets a red dot and the Notifications nav item shows the count. The count is the existing `?unread=true&pageSize=1` call (no new route), shared by `components/unread-provider.tsx`; it refetches on realtime changes, window focus and after mark read, and only once the session is restored. To hear about mark read, `lib/notification-api.ts` (B's) now fires `fms:notifications-changed` after `markRead` and `markAllRead` succeed.
- UX review of every screen, both roles, desktop and 360 px, from the code (no browser pass) ([PR #55](https://github.com/ppanturat/financial-management-system/pull/55)). Fixed in A's files:
  - Quotation detail: "Create invoice" is hidden once nothing is left to invoice ([D22](DECISIONS.md#d22)); the Details card shows "Invoiced (before VAT)" and "Left to invoice"; the Approved banner says when it is fully invoiced.
  - Admin pages opened by a USER: the "Admins only." dead end now links to the dashboard.
  - Edit user on yourself: says why role and Active are missing.
  - Activity logs: "Clear filters" sits next to the filters whenever one is set, not only on the empty state.
  - Profile, LINE card: the code's expiry time is Bangkok time ([D16](DECISIONS.md#d16)); the steps read 1. add the LINE account as a friend, 2. send the code.
  - Words: "Log out" is now "Sign out" to match "Sign in"; the activity log says "Signed in".
  - Dashboard: says so when the 6-month chart has nothing to show.
- Read-only browser pass on the local apps as admin and as USER, every screen at 360, 768, 1280 and 1440 px ([PR #55](https://github.com/ppanturat/financial-management-system/pull/55)). No page scrolls sideways; the bell count, the 9+ badge, the More dot, the status table without a scrollbar, the full dashboard rows and the red Sign out hover all work. One fix: the activity logs table scrolled inside its card at 768, so it now shows from 1280 (cards below, 2 per row from 768), as the other lists do. Nothing new for B or C. "Nothing waiting for approval" was not seen live: the admin had 2 submitted documents, and the pass changed no data.
- Confirmed [D27](DECISIONS.md#d27): a quotation or invoice subtotal must be above 0 (400 with a clear message if every line totals 0); one line with unit price 0 is still allowed. Checked on create and edit, with unit and e2e tests. api.md links it ([PR #52](https://github.com/ppanturat/financial-management-system/pull/52)).
- Session kept when the server fails, as B asked: `refreshSession()` in `frontend/lib/api.ts` now treats only 401 and 403 as logged out. On a 5xx or network error it keeps the token and throws `ApiError` (status 0 for network), still one refresh at a time. On page load AuthProvider shows an error banner with "Try again" instead of going to Login; a failed refresh inside `api()` reaches the page's own error banner ([PR #54](https://github.com/ppanturat/financial-management-system/pull/54)).
- Receipt PDF checked by hand on the live site (RC-20261212-0003): OK. Invoice and receipt PDFs are now both checked online and ticked in PLAN.md.

**Next**
- For B: `lib/notification-api.ts` now fires `fms:notifications-changed` on `window` after `markRead` and `markAllRead` succeed, so the header bell drops at once ([PR #55](https://github.com/ppanturat/financial-management-system/pull/55)). Please keep it if you change those functions.
- For B: UX review findings on your screens ([PR #55](https://github.com/ppanturat/financial-management-system/pull/55)), not changed:
  - Invoice detail: "From quotation" in Details is plain text; make it a link to `/quotations/<quotationId>` so the user can go back to the quotation. (done, see 2026-12-13)
  - Receipt detail: "for INV-..." under the title is plain text; a link to the invoice would match the progress card. (done, see 2026-12-13)
  - Company settings: "Upload logo" and "Save changes" are both primary (lime). DESIGN.md allows one primary per screen; make Upload secondary. (done, see 2026-12-13)
  - Detail screens (invoice, receipt): after a failed Submit or Approve, the error's retry button reloads the document instead of trying the action again. Consider no retry button there, since the action button is right above. A's quotation detail has the same pattern; A will change it to match whatever you choose.
- For B: Invoice from quotation page (invoices/from-quotation) is a dead end when the quotation is fully invoiced (Left to invoice ฿0.00): it shows only the banner and a disabled Create button. Suggest: hide the form and show the quotation's lines, its invoices (with links) and a Back to quotation button. Low priority, since the quotation page already hides Create invoice at 0. (done, see 2026-12-13)
- For C: UX review findings on the PDFs ([PR #55](https://github.com/ppanturat/financial-management-system/pull/55)), not changed:
  - `download-pdf-button.tsx`: `URL.revokeObjectURL` runs right after `a.click()`; Firefox and Safari can cancel the download. Revoke it after a short delay (for example `setTimeout(..., 1000)`).
  - Print preview (`/quotation/:id/print` and the others): on an error the page has only a red line, no way back. Add a link back to the document.
  - Every PDF failure says "Check your connection", also for 403 or 404. Use `ErrorBanner` (it already tells these apart) or a message per status.
- For C: README has the infra setup guide and Docker section; add your parts in the marked places, don't replace existing sections. (done, see 2026-12-12 C, 64)
- For C: A already did part of three of your PLAN items: (README, the API role check and swagger are done, see 2026-12-12 C; only clicking through the screens is still open)
  - Setup guide (README): the infra setup guide ([PR #51](https://github.com/ppanturat/financial-management-system/pull/51)) and the "Run with Docker" section ([PR #49](https://github.com/ppanturat/financial-management-system/pull/49)). You still write the intro, local dev steps, seed data and test accounts in the marked places.
  - Test as User and as Admin: A ran a live API end-to-end test, 43 of 43 checks passed, and email, LINE and the invoice PDF were OK ([PR #50](https://github.com/ppanturat/financial-management-system/pull/50)). You still click through the screens as a user and as an admin, and check the quotation and receipt PDFs.
  - More detailed swagger docs: every route already has basic Swagger decorators (tags and response types), added with each feature PR, for example [PR #17](https://github.com/ppanturat/financial-management-system/pull/17), [PR #28](https://github.com/ppanturat/financial-management-system/pull/28), [PR #37](https://github.com/ppanturat/financial-management-system/pull/37) and [PR #44](https://github.com/ppanturat/financial-management-system/pull/44). You still add descriptions and examples.
  - Please double-check these and tick your PLAN items yourself.
- Realtime: run `npm run db:migrate`, turn off "Allow public access" in Supabase Realtime settings, and set `SUPABASE_JWT_SECRET` in the backend Vercel project. (done, see 2026-12-12)
- For B: the frontend subscription can start; the payload and topics are in api.md "Realtime". ([PR #45](https://github.com/ppanturat/financial-management-system/pull/45)) (done, see 2026-12-12)
- LINE: set the three LINE variables in the backend Vercel project and set the webhook URL to `<backend URL>/line/webhook` in the LINE Developers console (turn on "Use webhook"). (done, see 2026-12-12)
- For B: Notifications section in api.md reviewed, OK. (done, see 2026-12-12)
### B (Risa)
**Done**
- Receipt API ([PR #37](https://github.com/ppanturat/financial-management-system/pull/37)): `POST`, `GET`, `GET /:id`, `PUT /:id`, `DELETE /:id` on `/receipt`, plus `submit`, `approve` and `reject`. Activity logs and notifications as for invoices.
- [D9](DECISIONS.md#d9) and [D15](DECISIONS.md#d15): lock the invoice row (`SELECT ... FOR UPDATE`), then re-sum its receipts that are not REJECTED. Runs on create, edit and resubmit from REJECTED; submit from DRAFT and approve add nothing, so they skip it.
- Proposed [D25](DECISIONS.md#d25): a receipt belongs to the invoice owner, its invoice and customer are fixed on create, invoice responses add `remainingAmount`, and `GET /receipt?invoiceId=` lists one invoice's receipts.
- Tests: unit and e2e for the receipt module. A mutation pass on the lock, the cap, ownership and `remainingAmount` killed 12 of 12 mutants.
- Email on submit, approve and reject ([D17](DECISIONS.md#d17)): plain text with number, customer, total, reason and link, sent after the response, 5 s timeout, skipped without SMTP variables ([PR #40](https://github.com/ppanturat/financial-management-system/pull/40)).
- Notifications list API: `GET /notifications`, `PUT /notifications/:id/read`, `PUT /notifications/read-all` ([PR #40](https://github.com/ppanturat/financial-management-system/pull/40)).
- A applied the [D22](DECISIONS.md#d22) migration: a second invoice for one quotation is now capped instead of returning 500.
- Receipt screens: list, detail with submit, approve and reject, and one create and edit form opened from the invoice's Record payment button. The invoice now shows paid, on draft or submitted, and left to record, plus its receipts ([PR #42](https://github.com/ppanturat/financial-management-system/pull/42)).
- From quotation: the percent starts at what is left, and a disabled button says why ([PR #42](https://github.com/ppanturat/financial-management-system/pull/42)).
- Notifications screen: All and Unread tabs, mark one or all as read, and a tap opens the document and marks it read. Rows show only the API message, so the sender, amount and "sent by LINE and email" drawn on the canvas are left out ([PR #43](https://github.com/ppanturat/financial-management-system/pull/43)).
- Realtime in the frontend ([D18](DECISIONS.md#d18)): notifications and the quotation, invoice and receipt lists and detail pages refetch when a `changed` event arrives, after a reconnect and when the tab is opened again. Edit forms never refetch. Uses `@supabase/realtime-js`. Tested against a fake Supabase server, not the real project yet ([PR #45](https://github.com/ppanturat/financial-management-system/pull/45)).
- Responsive layout and error messages: the quotation and invoice forms no longer scroll sideways on a phone, item lines and receipts become cards when narrow, lists show cards below 1280 px, a failed Save or Submit jumps to the problem, error texts are clearer and there is a "Page not found" page. Checked at 360, 1024, 1280, 1440 and 1600 px against a fake backend, not on the live site or a real phone ([PR #48](https://github.com/ppanturat/financial-management-system/pull/48)).

**Next**
- After the deploy, test on the live site: two browsers, submit and approve, and the other page updates by itself ([D18](DECISIONS.md#d18)). Also that the email arrives and the response does not wait for it ([D17](DECISIONS.md#d17)).
- For A: please set these in the Vercel backend project and redeploy, or no email is sent ([D17](DECISIONS.md#d17)): `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS` (C's Gmail app password, no spaces), `MAIL_FROM`, `APP_URL` (the live frontend URL). Names are in `backend/.env.example`. (done, see 2026-12-12)
- For A: realtime needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the Vercel frontend project (publishable key only, never the secret key), then a redeploy. Needed by Sun morning, or we use the [D18](DECISIONS.md#d18) fallback at noon. (done, see 2026-12-12)
- For A: the [D18](DECISIONS.md#d18) fallback needs more than the Supabase setting. A public subscriber does not get private messages, so `private: true` in your `realtime.service.ts` and `PRIVATE_CHANNELS` in `frontend/lib/realtime.ts` must both change to false ([PR #45](https://github.com/ppanturat/financial-management-system/pull/45)). (not needed: private realtime works, see 2026-12-12)
- For A: I added one `useRealtime` line to your quotation list and detail pages, and the two names to `frontend/.env.example` ([PR #45](https://github.com/ppanturat/financial-management-system/pull/45)). (seen)
- For A: admin accounts need real email addresses before the demo; mail to an `@example.com` address bounces. (done, see 2026-12-12)
- For A: LINE ([D20](DECISIONS.md#d20)): fill `sendLine(lineUserIds, message)` in `backend/src/notifications/line.ts`. It already runs after commit, next to the email, with a 5 s timeout; `notifications.service.ts` needs no change. (done, see 2026-12-12)
- For A: please review the new response shapes under Notifications in docs/api.md (your file). (done, see 2026-12-12)
- For A: receipt numbers on your Activity log page are links now (one line in `activity-logs-screen.tsx`, [PR #42](https://github.com/ppanturat/financial-management-system/pull/42)). (seen)
- For A: the red unread badge and header bell on the canvas are not built. They belong in your app layout; `useRealtime` from `frontend/lib/use-realtime.ts` can keep the count live. Optional ([PR #45](https://github.com/ppanturat/financial-management-system/pull/45)). (done, see 2026-12-12)
- For A: the PLAN item "Activity logs written for every action" still says receipts are not built. `receipt.service.ts` now writes them ([PR #37](https://github.com/ppanturat/financial-management-system/pull/37)), so please check and tick it. (done, see 2026-12-12)
- For A: I changed your quotation list, form and detail for phones (the lines table is now shared in `components/doc/items-view.tsx`) and added `app/not-found.tsx` ([PR #48](https://github.com/ppanturat/financial-management-system/pull/48)). (seen)
- For A: in `frontend/lib/api.ts`, `refreshSession()` returns null when the server fails or is unreachable, so a signed-in user lands on Login as if signed out. Please keep the session and show an error unless the answer is 401. (done, see 2026-12-12)
- For C: receipt responses match `ReceiptDetail` in `frontend/components/pdf/types.ts`, so the receipt PDF can be tested once this PR is deployed. (done, A checked the receipt PDF on the live site, see 2026-12-12)

## 2026-12-11 (Fri)
### A (Dear)
**Done**
- `notify()` stub that writes in-app rows only ([D20](DECISIONS.md#d20)) ([PR #15](https://github.com/ppanturat/financial-management-system/pull/15)) (from git).
- App layout, navigation and placeholder pages ([PR #16](https://github.com/ppanturat/financial-management-system/pull/16)) (from git).
- Quotation API: create, list, detail, edit, delete ([PR #17](https://github.com/ppanturat/financial-management-system/pull/17)) (from git).
- Quotation submit, approve and reject, with activity logs and notify ([PR #20](https://github.com/ppanturat/financial-management-system/pull/20)). Shared approval code in `backend/src/common/approval.ts` and `reject.dto.ts` (from git).
- Quotation screens: list, form, detail and approval actions ([PR #25](https://github.com/ppanturat/financial-management-system/pull/25)) (from git).
- Quotation screens reuse B's shared pieces in `frontend/components/doc/`, as B asked ([PR #25](https://github.com/ppanturat/financial-management-system/pull/25)) (from git).
- CLAUDE.md: typed API functions for each feature live in `lib/<feature>-api.ts` and call `api()`, as B suggested ([PR #25](https://github.com/ppanturat/financial-management-system/pull/25)) (from git).
- Approved B's FormData commit in `lib/api.ts` ([PR #29](https://github.com/ppanturat/financial-management-system/pull/29)) (from git).
- Confirmed [D22](DECISIONS.md#d22) ([PR #26](https://github.com/ppanturat/financial-management-system/pull/26)). Migration `20261211000000_invoice_quotation_many` drops the unique index on `invoices.quotation_id` and adds a normal index. Quotation detail now returns `invoicedSubtotal` and `remainingSubtotal`. CLAUDE.md, DECISIONS.md, api.md and schema.md updated (from git).
- Admin user management API: `GET`, `POST`, `PATCH /users` ([PR #28](https://github.com/ppanturat/financial-management-system/pull/28)) (from git).
- Admin users screen ([PR #30](https://github.com/ppanturat/financial-management-system/pull/30)) (from git).
- Confirmed [D23](DECISIONS.md#d23) and wrote the company settings contract in api.md ([PR #31](https://github.com/ppanturat/financial-management-system/pull/31)) (from git).
- [D23](DECISIONS.md#d23) follow-ups (Supabase dashboard and A's files, needed for the logo upload). All done: bucket and env vars set up, FormData change merged in `frontend/lib/api.ts` ([PR #29](https://github.com/ppanturat/financial-management-system/pull/29)), api.md updated (from git). The checklist was:
  - Supabase Storage: create the bucket `company-assets` with Public ON, file size limit 2 MB, allowed MIME types `image/png` and `image/jpeg`. Add no policies: the backend uploads with the secret key, which bypasses RLS.
  - Environment: set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the Vercel backend project and in your local `backend/.env` (backend only, never in the frontend). Confirm the names, because [D18](DECISIONS.md#d18) reuses the secret key. Only the logo upload needs them (it answers 503 without them). Both are already in `backend/.env.example`.
  - `frontend/lib/api.ts`, in `send()`: when `opts.body instanceof FormData`, send it as is, with no `Content-Type` header and no `JSON.stringify` (the browser adds the multipart boundary). B adds this as its own commit in the frontend PR; approve it there.
  - `docs/api.md`, Company settings: PATCH takes the fields of docs/schema.md except `logo_url` (a `logoUrl` in the body is a 400). The logo route can answer 400 (no file, or not PNG or JPG), 413 (over 2 MB), 502 (storage refused) and 503 (storage not configured). GET also returns `defaultVatRate` (string, "7.00"), `defaultQuoteValidDays` and `updatedAt`.
- Docs cleanup: all docs rewritten in short plain sentences, LOG in this shared format. No decision, ID, API contract, field name or number changed.
- CLAUDE.md and `backend/.env.example`: removed `?pgbouncer=true&connection_limit=1` from `DATABASE_URL` to match the 10 Dec fix (PrismaPg does not use them).
- CLAUDE.md: added docs/DESIGN.md to the docs list. Passwords are hashed with bcrypt through the `bcryptjs` package.
- The full edit/delete rules moved from CLAUDE.md to docs/api.md ("Edit and delete rules"). CLAUDE.md keeps a summary and a link.
- api.md: 409 now reads "conflict with the current state" (wrong status, the [D22](DECISIONS.md#d22) cap, or a duplicate unique value). This is what the API already did.
- DECISIONS.md: [D6](DECISIONS.md#d6) moved to a new "Replaced" section (same ID). Added "[D19](DECISIONS.md#d19): not used". The [D23](DECISIONS.md#d23) follow-ups are now one done line.
- DESIGN.md: notification text now matches the code (`notificationMessage`): `NUMBER was approved`, or `NUMBER was rejected: reason`.
- PLAN.md: ticked everything merged so far; items not yet checked on the live site say "(merged, check online)".
- TEAM-WORKFLOW.md: CI must pass before merge.

**Problems and fixes**
- Problem: the login button stayed stuck after logout. Cause: `cacheComponents` keeps the login page's state after you navigate away. Fix: clear the password and error on logout, and always reset "submitting" in `finally` ([PR #27](https://github.com/ppanturat/financial-management-system/pull/27)) (from git).
- Problem: Download PDF on the quotation detail showed "We couldn't load this document", and the error sat beside the buttons, not under them. Cause: `loadPdfData` fetched the document and `GET /settings/company` together with `Promise.all`; that route was not on the branch yet (B, [PR #24](https://github.com/ppanturat/financial-management-system/pull/24)), so its 404 failed the whole download. The button wrapped itself and the error in its own `inline-flex flex-col` box, so the error stayed inside that box in the action row. Fix: a 404 from settings now falls back to empty company details (the PDF prints without the header and bank details). The wrapper is now `contents` and the error is `order-last basis-full`, so it drops to its own line under the flex-wrap action row ([PR #25](https://github.com/ppanturat/financial-management-system/pull/25)) (from git).

**Next**
- Open flag: api.md names `SUPABASE_JWT_SECRET` (realtime token, [D18](DECISIONS.md#d18)), but it is not in `backend/.env.example` yet. Add it with the realtime work. Closed 12 Dec: added with the realtime work.

### B (Risa)
**Done**
- Shared backend helpers `bangkokToday`, `nextNumber` and `calcTotals`, with tests ([PR #9](https://github.com/ppanturat/financial-management-system/pull/9)) (from git).
- Invoice module merged ([PR #11](https://github.com/ppanturat/financial-management-system/pull/11)): `POST /invoice`, `GET /invoice`, `GET /invoice/:id`, plus shared helpers in `backend/src/common`.
- Proposed [D22](DECISIONS.md#d22) ([PR #18](https://github.com/ppanturat/financial-management-system/pull/18)): one quotation can have many invoices, capped at the quotation subtotal. Waiting for A. It needs a schema change and doc updates that only A may make (listed in [D22](DECISIONS.md#d22)). (confirmed in [PR #26](https://github.com/ppanturat/financial-management-system/pull/26))
- From-quotation merged ([PR #19](https://github.com/ppanturat/financial-management-system/pull/19)): `POST /invoice/from-quotation/:quotationId` with optional `percent` and the [D22](DECISIONS.md#d22) cap.
- `PUT /invoice/:id` and `DELETE /invoice/:id`: owner only, DRAFT or REJECTED. The [D22](DECISIONS.md#d22) cap is re-checked on every save.
- New shared helpers `ownerChangeableWhere` and `statusChangedToConflict(label)` in `backend/src/common/document-write.ts`.
- Invoice approval: `PUT /invoice/:id/submit`, `/approve` and `/reject`. Same rules and notifications as quotation (via `common/approval.ts`). `InvoiceModule` now imports `NotificationsModule`. (PUT, DELETE and approval: [PR #22](https://github.com/ppanturat/financial-management-system/pull/22).)
- The [D22](DECISIONS.md#d22) cap is re-checked only on resubmit from REJECTED. A REJECTED invoice is outside the sum, so submitting adds it back. Submit from DRAFT and approve add nothing, so they skip it.
- Invoice screens (frontend, [PR #23](https://github.com/ppanturat/financial-management-system/pull/23)): list, detail with submit/approve/reject and the reject-reason dialog, create and edit form, and "from quotation" with the percent field.
- Shared frontend pieces for everyone: `frontend/components/doc/` (Button, Banner, Card, Field, Dialog, reject and delete dialogs, items editor, error banner), `lib/use-load.ts` and `lib/invoice-api.ts`.
- Company settings backend ([PR #24](https://github.com/ppanturat/financial-management-system/pull/24)): `GET` and `PATCH /settings/company`, and `POST /settings/company/logo` (Supabase Storage, PNG or JPG, max 2 MB).
- Proposed [D23](DECISIONS.md#d23). A's to-do (bucket, env vars, `lib/api.ts` FormData, `docs/api.md`) was in docs/DECISIONS.md; it is now in A's section above. (confirmed in [PR #31](https://github.com/ppanturat/financial-management-system/pull/31))
- Company settings screen (frontend, `/settings/company`, admins only, [PR #29](https://github.com/ppanturat/financial-management-system/pull/29)): edit company details, printed text and bank details (only changed fields are sent), and upload the logo (choose, preview, Upload).
- `send()` in `lib/api.ts` now passes a FormData body through without `JSON.stringify` and without a `Content-Type` header (its own commit in [PR #29](https://github.com/ppanturat/financial-management-system/pull/29)).

**Next**
- Not built yet: History (activity logs) and Record payment (receipts).
- The "left to invoice" amount shows once the quotation response has `invoicedSubtotal` and `remainingSubtotal` ([D22](DECISIONS.md#d22), A).
- The PDF buttons work once the company settings backend is merged and deployed.
- The logo works online only after the [D23](DECISIONS.md#d23) bucket and env vars exist.
- Default VAT rate and quote validity are not on the settings screen: no form reads them yet.
- For A: `quotation.service.ts` has private copies of `ownerChangeableWhere` and `statusChangedToConflict`. After the deadline they can switch to the common ones. Not urgent.
- For A: the quotation screens are still a placeholder, so reuse the shared pieces instead of making new ones. (done, see 2026-12-11)
- For A: `lib/invoice-api.ts` calls `api()`, so every request still goes through it. CLAUDE.md could say "typed functions per feature live in lib/<feature>-api.ts and call api()". (done, see 2026-12-11)
- For A: the FormData commit in `lib/api.ts` needs your approval. (done, see 2026-12-11)

### C (P) (from git)
**Done**
- Test templates for the LINE OA and Gmail messages in `test/message-test/` (`.example` files; the real files are git-ignored) ([PR #10](https://github.com/ppanturat/financial-management-system/pull/10)).
- CI workflow `.github/workflows/ci.yml` ([PR #14](https://github.com/ppanturat/financial-management-system/pull/14)). It runs on every PR into `main` and every push to `main`, for frontend and backend: `npm ci`, lint, build, backend unit tests, and a Docker build once `backend/Dockerfile` exists.
- PDFs for quotation, invoice and receipt with `@react-pdf/renderer` ([PR #21](https://github.com/ppanturat/financial-management-system/pull/21)): print pages at `/quotation/[id]/print`, `/invoice/[id]/print`, `/receipt/[id]/print`, and a Download PDF button. Code in `frontend/components/pdf/`. Font: Poppins (Latin).

**Problems and fixes**
- Problem: the first CI PR ([#12](https://github.com/ppanturat/financial-management-system/pull/12)) was merged, then reverted ([#13](https://github.com/ppanturat/financial-management-system/pull/13)). Fix: merged again in [PR #14](https://github.com/ppanturat/financial-management-system/pull/14). The reason is not in git.

## 2026-12-10 (Thu)
### Team
**Done**
- Repo created with docs/ and CLAUDE.md (no app code yet).
- Team meeting. Roles: A = Dear (lead), B = Risa, C = P.
  - Confirmed as proposed: [D1](DECISIONS.md#d1)-[D7](DECISIONS.md#d7), [D9](DECISIONS.md#d9)-[D11](DECISIONS.md#d11), [D13](DECISIONS.md#d13), [D14](DECISIONS.md#d14).
  - Decided: [D8](DECISIONS.md#d8) (Admin may approve own documents), [D15](DECISIONS.md#d15) (lock the invoice row for receipts), [D16](DECISIONS.md#d16) (Bangkok business dates), [D18](DECISIONS.md#d18) (private realtime channel).
  - Proposed, waiting for A: [D12](DECISIONS.md#d12) (refresh token in an httpOnly cookie), [D17](DECISIONS.md#d17) (LINE and email after the response; changes [D11](DECISIONS.md#d11)), [D18](DECISIONS.md#d18) rollout.

**Next**
- A scaffolds frontend/ and backend/ and deploys.
- B tests a deploy and sketches invoice and receipt screens.
- C sets up the LINE OA and email sender.

### B (Risa)
**Done**
- Added docs/DECISIONS.md and docs/LOG.md.
- [PR #1](https://github.com/ppanturat/financial-management-system/pull/1) (decisions, log) merged by B.
- PLAN.md reorganized by person; CLAUDE.md Ownership now points to it.
- Original assignment moved to docs/assignment/.
- Opened [D20](DECISIONS.md#d20) (notifications module owner).
- Added docs/DESIGN.md: design rules from the canvas ([PR #4](https://github.com/ppanturat/financial-management-system/pull/4)) (from git).

### A (Dear)
**Done**
- Confirmed [D12](DECISIONS.md#d12) (refresh token cookie, `/api` rewrite), [D17](DECISIONS.md#d17) (sends after the response with waitUntil), [D18](DECISIONS.md#d18) (private realtime from the start; A sets up, B builds UI), [D20](DECISIONS.md#d20) (B owns notifications, A writes the stub).
- New [D21](DECISIONS.md#d21): API paths follow the spec (singular, PUT). api.md updated to match.
- Nothing proposed or open.
- Evening: docs clarified [D8](DECISIONS.md#d8), [D13](DECISIONS.md#d13), the LINE link expiry and the refresh cookie path.
- Evening: Supabase project in Singapore. Scaffolded `frontend/` (Next.js) and `backend/` (NestJS).
- Evening: Prisma 7 chosen. Client generated to `backend/src/generated/prisma`, pg driver adapter (`PrismaPg`), URLs in `prisma.config.ts`. Init and RLS migrations applied, one admin seeded.
- Evening: deployed two Vercel projects, both in sin1:
  - fms-frontend: https://fms-frontend-bbtea.vercel.app
  - fms-backend: https://fms-backend-bbtea.vercel.app
- Evening: Auth ([D12](DECISIONS.md#d12)) merged ([PR #7](https://github.com/ppanturat/financial-management-system/pull/7)) and verified on the live site: login, refresh with rotation, logout, `/auth/me`. Guards are global, so every route needs a login unless it is marked `@Public()`.

**Problems and fixes**
- Fixes for Vercel:
  - bcrypt replaced by bcryptjs (no native build).
  - `prisma generate` added to the build script.
  - `main.ts` no longer awaits `bootstrap()`. Awaiting it made every request fail with FUNCTION_INVOCATION_FAILED.
- Problem: `?pgbouncer=true&connection_limit=1` in `DATABASE_URL` does nothing: Prisma 7 with `PrismaPg` does not use them. Fix: removed. `PrismaPg` now times out after 5 s instead of hanging.
- Problem: eduroam blocks Postgres (the connection opens, then nothing comes back). Fix: use a phone hotspot for local DB work.
- Note: `/health` is on the backend URL. The frontend's path is `/api/health`; the frontend's own `/health` is a 404.
