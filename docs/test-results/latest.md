# Latest test results

Written by `node test/test-report.mjs`. Every run overwrites this file; `history.csv` keeps one line per run.

| | |
| --- | --- |
| Run at | 2026-12-14 14:42:49 (Bangkok) |
| Commit | `0a5c8b0` on `main` |
| Result | **All green** |

## Summary

| Check | Result | Time | What it covers |
| --- | --- | --- | --- |
| backend lint | PASS | 2.2 s | oxlint with type checking on `src/` and `test/` |
| backend unit | PASS 621/621 | 15.3 s | services, helpers, DTOs and controllers with the database replaced by stubs |
| backend e2e | PASS 210/210 | 9.3 s | real HTTP requests through the whole Nest app (guards, validation, roles), database stubbed |
| frontend lint | PASS | 8.8 s | eslint (Next.js rules) |
| frontend | PASS 110/110 | 8.7 s | helpers, the API client (token refresh), components, PDF rendering |
| role check | not run | | add `--roles` with a backend running on sample data |

## backend unit

| File | Tests | Failed |
| --- | ---: | ---: |
| `src/activity-logs/activity-logs.filter.spec.ts` | 10 |  |
| `src/activity-logs/activity-logs.service.spec.ts` | 2 |  |
| `src/auth/auth.service.spec.ts` | 7 |  |
| `src/auth/guards/guards.spec.ts` | 5 |  |
| `src/auth/route-access.spec.ts` | 2 |  |
| `src/common/add-days.spec.ts` | 9 |  |
| `src/common/approval.spec.ts` | 28 |  |
| `src/common/assert-owner-can-change.spec.ts` | 8 |  |
| `src/common/bangkok-date.spec.ts` | 5 |  |
| `src/common/date-only.spec.ts` | 11 |  |
| `src/common/decimal-string.spec.ts` | 10 |  |
| `src/common/document-number.spec.ts` | 6 |  |
| `src/common/document-write.spec.ts` | 6 |  |
| `src/common/list-query.dto.spec.ts` | 8 |  |
| `src/common/totals.spec.ts` | 15 |  |
| `src/dashboard/dashboard.service.spec.ts` | 8 |  |
| `src/health/health.controller.spec.ts` | 1 |  |
| `src/invoice/dto/create-invoice.dto.spec.ts` | 11 |  |
| `src/invoice/invoice.controller.spec.ts` | 2 |  |
| `src/invoice/invoice.from-quotation.spec.ts` | 25 |  |
| `src/invoice/invoice.mapper.spec.ts` | 13 |  |
| `src/invoice/invoice.service.spec.ts` | 24 |  |
| `src/invoice/invoice.transition.spec.ts` | 39 |  |
| `src/invoice/invoice.update.spec.ts` | 31 |  |
| `src/invoice/quotation-copy.spec.ts` | 13 |  |
| `src/line/line-signature.spec.ts` | 7 |  |
| `src/line/line.service.spec.ts` | 9 |  |
| `src/notifications/email.spec.ts` | 7 |  |
| `src/notifications/line.spec.ts` | 6 |  |
| `src/notifications/notifications.send.spec.ts` | 6 |  |
| `src/notifications/notifications.service.spec.ts` | 9 |  |
| `src/quotation/dto/create-quotation.dto.spec.ts` | 12 |  |
| `src/quotation/quotation.controller.spec.ts` | 2 |  |
| `src/quotation/quotation.mapper.spec.ts` | 9 |  |
| `src/quotation/quotation.service.spec.ts` | 83 |  |
| `src/realtime/realtime.controller.spec.ts` | 1 |  |
| `src/realtime/realtime.service.spec.ts` | 10 |  |
| `src/receipt/receipt.mapper.spec.ts` | 3 |  |
| `src/receipt/receipt.service.spec.ts` | 35 |  |
| `src/settings/dto/update-company-settings.dto.spec.ts` | 35 |  |
| `src/settings/logo-storage.spec.ts` | 15 |  |
| `src/settings/settings.controller.spec.ts` | 2 |  |
| `src/settings/settings.service.spec.ts` | 15 |  |
| `src/settings/template-config.spec.ts` | 21 |  |
| `src/settings/template-snapshot.spec.ts` | 8 |  |
| `src/users/users.controller.spec.ts` | 7 |  |
| `src/users/users.service.spec.ts` | 20 |  |

Slowest tests: UsersService.create lowercases the email, hashes the password and logs (931 ms); UsersService.update a password change revokes tokens and logs "passwor (803 ms); AuthService rejects a wrong password or unknown email with 401 (392 ms); UsersService.create 409 when a concurrent create wins the unique index (386 ms); UsersService.create 409 when the email is taken (385 ms)

## backend e2e

| File | Tests | Failed |
| --- | ---: | ---: |
| `test/app.e2e-spec.ts` | 1 |  |
| `test/auth.e2e-spec.ts` | 3 |  |
| `test/invoice.e2e-spec.ts` | 88 |  |
| `test/line.e2e-spec.ts` | 5 |  |
| `test/notifications.e2e-spec.ts` | 13 |  |
| `test/quotation.e2e-spec.ts` | 23 |  |
| `test/receipt.e2e-spec.ts` | 18 |  |
| `test/settings.e2e-spec.ts` | 42 |  |
| `test/swagger.e2e-spec.ts` | 13 |  |
| `test/users.e2e-spec.ts` | 4 |  |

Slowest tests: Auth (e2e) login -> me -> refresh (rotates) -> logout (236 ms); Invoice (e2e) login is required on every invoice route (401) (225 ms); Quotation (e2e) needs a login on every quotation route (401) (216 ms); Receipt (e2e) needs a login on every receipt route (401) (209 ms); Company settings (e2e) login is required on every settings route (401) (199 ms)

## frontend

| File | Tests | Failed |
| --- | ---: | ---: |
| `components/admin-only.spec.tsx` | 3 |  |
| `components/doc/error-banner.spec.tsx` | 13 |  |
| `components/doc/format.spec.ts` | 4 |  |
| `components/pdf/format.spec.ts` | 9 |  |
| `components/pdf/pdf-render.spec.tsx` | 14 |  |
| `components/pdf/template-config.spec.ts` | 15 |  |
| `components/settings/template-editor.spec.tsx` | 9 |  |
| `components/status-badge.spec.tsx` | 4 |  |
| `lib/api.spec.ts` | 13 |  |
| `lib/invoice-estimate.spec.ts` | 5 |  |
| `lib/money.spec.ts` | 14 |  |
| `lib/percent-share.spec.ts` | 7 |  |

Slowest tests: TemplateEditorScreen sends only what changed, and shows Saved (319 ms); PDF rendering (A4, one page for the sample documents) quotation: built (301 ms); TemplateEditorScreen refuses Thai text in a title and in the terms, an (281 ms); TemplateEditorScreen refuses a colour that is too light, and does not  (281 ms); PDF rendering (A4, one page for the sample documents) the terms block  (221 ms)

## Failures

None.
