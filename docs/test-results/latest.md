# Latest test results

Written by `node test/test-report.mjs`. Every run overwrites this file; `history.csv` keeps one line per run.

| | |
| --- | --- |
| Run at | 2026-12-14 00:17:50 (Bangkok) |
| Commit | `0e6a376` (with uncommitted changes) on `c/update-swagger` |
| Result | **All green** |

## Summary

| Check | Result | Time | What it covers |
| --- | --- | --- | --- |
| backend lint | PASS | 1.6 s | oxlint with type checking on `src/` and `test/` |
| backend unit | PASS 619/619 | 19.8 s | services, helpers, DTOs and controllers with the database replaced by stubs |
| backend e2e | PASS 180/180 | 11.4 s | real HTTP requests through the whole Nest app (guards, validation, roles), database stubbed |
| frontend lint | PASS | 14.9 s | eslint (Next.js rules) |
| frontend | PASS 110/110 | 12.4 s | helpers, the API client (token refresh), components, PDF rendering |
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
| `src/line/line.service.spec.ts` | 9 |  |
| `src/line/line-signature.spec.ts` | 7 |  |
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
| `src/users/users.service.spec.ts` | 18 |  |

Slowest tests: UsersService.update a password change revokes tokens and logs "passwor (1.0 s); UsersService.create lowercases the email, hashes the password and logs (1.0 s); UsersService.create 409 when the email is taken (579 ms); AuthService rejects a wrong password or unknown email with 401 (545 ms); UsersService.create 409 when a concurrent create wins the unique index (508 ms)

## backend e2e

| File | Tests | Failed |
| --- | ---: | ---: |
| `test/app.e2e-spec.ts` | 1 |  |
| `test/auth.e2e-spec.ts` | 3 |  |
| `test/invoice.e2e-spec.ts` | 88 |  |
| `test/line.e2e-spec.ts` | 5 |  |
| `test/notifications.e2e-spec.ts` | 13 |  |
| `test/receipt.e2e-spec.ts` | 18 |  |
| `test/settings.e2e-spec.ts` | 42 |  |
| `test/swagger.e2e-spec.ts` | 10 |  |

Slowest tests: Invoice (e2e) login is required on every invoice route (401) (334 ms); Auth (e2e) login -> me -> refresh (rotates) -> logout (326 ms); Receipt (e2e) needs a login on every receipt route (401) (293 ms); Company settings (e2e) login is required on every settings route (401) (265 ms); LINE (e2e) webhook: 200 without login for a valid signature over the r (243 ms)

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

Slowest tests: PDF rendering (A4, one page for the sample documents) quotation: built (650 ms); PDF rendering (A4, one page for the sample documents) the terms block  (365 ms); TemplateEditorScreen sends only what changed, and shows Saved (341 ms); PDF rendering (A4, one page for the sample documents) invoice: built-i (335 ms); TemplateEditorScreen refuses Thai text in a title and in the terms, an (300 ms)

## Failures

None.
