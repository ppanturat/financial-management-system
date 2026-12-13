# API contract

How the frontend and the backend talk: every route, who may call it, what it takes and what it answers.
- Changes go through A only. Swagger at `/docs` must match this file.
- "D" numbers such as [D22](DECISIONS.md#d22) point to the decision behind a rule, in docs/DECISIONS.md.

## Words used here
- **Owner**: the user who created the document (`created_by`). A receipt belongs to the owner of its invoice ([D25](DECISIONS.md#d25)).
- **Access token**: a short-lived login proof (15 min) that the frontend sends with each request.
- **Refresh token**: a longer-lived proof (7 days) in a cookie. It only gets a new access token. Each use replaces it with a new one ("rotates"), and the old one stops working.
- **Money string**: an amount sent as text with 2 decimals, such as `"1070.00"`, so no rounding is lost.
- **Bangkok day**: a calendar day in Thai time (UTC+7). Document numbers, default dates and date filters use it ([D16](DECISIONS.md#d16)).
- **Cap**: an upper limit on what can be billed or paid: invoices may not add up to more than their quotation ([D22](DECISIONS.md#d22)), receipts not more than their invoice ([D9](DECISIONS.md#d9)).
- **Template snapshot**: a copy of the print template saved when a document is approved, so its PDF never changes afterwards ([D29](DECISIONS.md#d29)).

## Base URL and auth ([D12](DECISIONS.md#d12))
- The frontend calls `/api/...`. A Next.js rewrite (a server-side forward) sends `/api/:path*` to the backend (`BACKEND_URL`). The browser only ever talks to the frontend's domain, so no CORS (cross-site request) setup is needed.
- Paths below are backend paths. Example: the frontend calls `/api/quotation/123`, the backend receives `/quotation/123`.
- Access token: returned in the JSON body, kept in memory (a variable, not localStorage), sent as `Authorization: Bearer <accessToken>`.
- Refresh token: set by the backend as a cookie `refresh_token` (httpOnly, Secure, SameSite=Lax, Path=/api/auth, 7 days). httpOnly means JavaScript can never read it.
- On page load or a 401, the frontend calls `POST /auth/refresh` once, then retries the request. If refresh fails, go to the login page.

## Conventions
- JSON only. Money is a string with 2 decimals, e.g. `"1070.00"`. Dates are `YYYY-MM-DD`.
- Lists accept `?page=1&pageSize=20&status=&search=` and return `{ "data": [], "total": 0, "page": 1, "pageSize": 20 }`.
- Errors return `{ "statusCode": 400, "message": "text or list", "error": "Bad Request" }`.
- 401 = not logged in, 403 = wrong role or not owner, 404 = not found, 409 = conflict with the current state (wrong status for this action, the [D22](DECISIONS.md#d22) cap, or a duplicate unique value such as a user's email).
- Users see only their own documents. Admin sees all.

## Auth
| Method | Path | Role | Body / notes |
| --- | --- | --- | --- |
| POST | /auth/login | All | `{ email, password }` -> `{ accessToken, user }` and sets the refresh cookie |
| POST | /auth/refresh | All | no body, reads the cookie -> `{ accessToken, user }`, rotates the cookie (old token revoked) |
| POST | /auth/logout | Logged in | no body, revokes the token and clears the cookie |
| GET | /auth/me | Logged in | -> `user` |

`user` = `{ id, name, email, role, isActive, lineLinked }`

The backend must set the refresh cookie with `Path=/api/auth` (the path the browser sees), not `/auth`. The rewrite strips `/api`, but the browser only sends the cookie to paths under `/api/auth`.

## Users (Admin)
| Method | Path | Body / notes |
| --- | --- | --- |
| GET | /users | `?page=1&pageSize=20&search=` (search on name or email; no `status`) -> paged list of `user` |
| POST | /users | `{ name, email, password, role }` -> 201 `user` |
| PATCH | /users/:id | `{ name?, email?, role?, isActive?, password? }` -> 200 `user` |

All routes are ADMIN only (403 otherwise). Responses use the `user` shape from Auth and never include the password hash or LINE code fields.
- `email` is trimmed and lowercased; 409 if another user has it. `password` is 8 to 72 characters, stored as a bcrypt hash.
- PATCH: 404 if the user does not exist. An admin cannot deactivate themselves or change their own role (400). Sending the same value is not a change.
- Deactivating a user, changing their role or changing their password revokes all their refresh tokens. Their current access token still works until it expires (at most 15 min).
- Logs: POST writes `USER_CREATE` with `details: { userId, email, role }`. A PATCH that changes something writes `USER_UPDATE` with `details: { userId, changed: [field names] }`; `password` appears only as a name, never a value. A PATCH with no change writes nothing.

## Quotation ([D21](DECISIONS.md#d21))
| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | /quotation | User/Admin | list |
| POST | /quotation | User/Admin | create as DRAFT |
| GET | /quotation/:id | User/Admin | detail with items |
| PUT | /quotation/:id | Owner | full update incl. items; only DRAFT or REJECTED |
| DELETE | /quotation/:id | Owner | only DRAFT or REJECTED |
| PUT | /quotation/:id/submit | Owner | DRAFT or REJECTED -> SUBMITTED |
| PUT | /quotation/:id/approve | Admin | SUBMITTED -> APPROVED |
| PUT | /quotation/:id/reject | Admin | `{ reason }`, SUBMITTED -> REJECTED |

Create or update body:
```json
{
  "customerName": "ABC Co., Ltd.",
  "customerAddress": "123 Road, Bangkok",
  "customerContact": "abc@example.com",
  "customerTaxId": "0105500000000",
  "issueDate": "2026-12-11",
  "validUntil": "2027-01-10",
  "vatRate": "7.00",
  "notes": "",
  "items": [{ "description": "Website design", "quantity": "1", "unitPrice": "10000.00" }]
}
```

Field rules (400 otherwise, [D27](DECISIONS.md#d27)):
- `quantity`: above 0. `unitPrice`: 0 or more, so a free line is allowed. Both strings with at most 2 decimals.
- The subtotal must be above 0: one free line is fine, but if every line totals 0 the answer is 400 ("The subtotal must be above 0.00...").
- `vatRate`: 0 to 100, at most 2 decimals.
- Dates are real `YYYY-MM-DD` days. `validUntil` (invoice: `dueDate`) is not before `issueDate`.
- 1 to 100 items. A line total, the subtotal or the total above 9,999,999,999.99 is 400.

Detail response adds: `id, number, status, subtotal, vatAmount, total, items[].lineNo, items[].lineTotal, createdBy {id,name}, approvedBy {id,name} | null, approvedAt, rejectReason, createdAt, updatedAt`.

Detail responses of all three documents (`GET /<doc>/:id`, and the single document that create, PUT, submit, approve and reject return) also have `templateSnapshot`: the print template the document keeps, saved on approve, in the same complete shape as `templateConfig` under Company settings, or `null` until approved ([D29](DECISIONS.md#d29)). The PDF uses it when it is not null, otherwise the current `templateConfig`. Lists do not have it.

Quotation detail also has `invoicedSubtotal` (sum of the subtotals of its invoices that are not REJECTED) and `remainingSubtotal` (quotation subtotal minus that, never below 0), both money strings ([D22](DECISIONS.md#d22)). The list does not.

## Edit and delete rules (quotation, invoice and receipt)
- Backend: use `assertOwnerCanChange(doc, user)` from `src/common/`.
- Order of checks: body validation (400) -> not found (404) -> not the owner, admins included (403) -> not DRAFT or REJECTED (409).
- The write also filters on the status, so a status change made in between gives 409.
- PUT is a full update: replace all item rows and recalculate totals.
- PUT keeps the status (REJECTED stays REJECTED) and the `rejectReason`. A missing `issueDate` keeps the stored one.
- DELETE returns 204 with no body. Items go with the document (cascade).
- UPDATE and DELETE activity logs include `{ number }`.

## Invoice
Same routes and rules as quotation under `/invoice`, plus:
| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| POST | /invoice/from-quotation/:quotationId | Owner of quotation or Admin | the quotation must be APPROVED; optional body `{ "percent": "40.00" }`, rules below |

From a quotation ([D22](DECISIONS.md#d22)):
- Copies the customer and the items of an APPROVED quotation (409 if it is not APPROVED).
- `percent` is the share of the quotation to bill: above 0 and at most 100 ([D27](DECISIONS.md#d27)), at most 2 decimals. Default 100. So `"0.50"` is allowed and `"0"` is 400.
- 409 if this invoice and the quotation's other invoices that are not REJECTED would add up to more than the quotation subtotal (the cap).

- Body adds `dueDate` and `paymentTerms`, and drops `validUntil`.
- Response (list and detail) adds `quotationId, quotationNumber, paidAmount, remainingAmount`.
- `paidAmount` is the sum of its APPROVED receipts.
- `remainingAmount` is the most a new receipt may be: the total minus its receipts that are not REJECTED, never below 0 ([D9](DECISIONS.md#d9)).

## Receipt
Same routes and status rules as invoice under `/receipt`: `POST`, `GET`, `GET /:id`, `PUT /:id`, `DELETE /:id` and `PUT /:id/submit`, `/approve`, `/reject` ([D25](DECISIONS.md#d25)). Create body:
```json
{
  "invoiceId": "uuid",
  "receiptDate": "2026-12-12",
  "paymentDate": "2026-12-12",
  "amount": "10700.00",
  "paymentMethod": "BANK_TRANSFER",
  "transactionRef": "TX123",
  "receivedBy": "Somchai"
}
```
- `invoiceId`: an APPROVED invoice you own (Admin: any). 404 if it does not exist, 403 if it is not yours, 409 if it is not APPROVED.
- `receiptDate` is optional (Bangkok today on create, kept on edit). `paymentDate` is required. Both are YYYY-MM-DD.
- `amount`: a string above 0 with at most 2 decimals. With the invoice's other receipts that are not REJECTED it may not exceed the invoice total, otherwise 409 with the amount left ([D9](DECISIONS.md#d9), [D15](DECISIONS.md#d15)). Checked on create, edit and resubmit from REJECTED.
- `paymentMethod`: `BANK_TRANSFER`, `CASH` or `CREDIT_CARD`. `transactionRef` and `receivedBy` are optional; `""` is stored as null.
- The customer is copied from the invoice. The receipt belongs to the invoice owner (`createdBy`), also when an Admin records it, so the owner submits it and an Admin approves it ([D25](DECISIONS.md#d25)).
- `PUT /receipt/:id` takes the create body without `invoiceId` (400 if sent): the invoice and the customer never change. The edit and delete rules above apply (there are no items).
- `GET /receipt` also takes `?invoiceId=` (the receipts of one invoice). `search` matches the number or the customer name.
- Response (list rows and detail have the same fields, except that only the detail has `templateSnapshot`, see Quotation): `id, number, status, invoiceId, invoiceNumber, customerName, customerAddress, customerContact, customerTaxId, receiptDate, paymentDate, amount, paymentMethod, transactionRef, receivedBy, createdBy {id,name}, approvedBy {id,name} | null, approvedAt, rejectReason, createdAt, updatedAt`.

## Notifications
| Method | Path | Notes |
| --- | --- | --- |
| GET | /notifications | `?page=1&pageSize=20&unread=true` -> paged list of `notification`, newest first |
| PUT | /notifications/:id/read | -> `notification` |
| PUT | /notifications/read-all | -> `{ "updated": 3 }` |

Login required. Everyone, Admin included, sees only their own notifications; another user's `id` is 404.
- `unread=true` lists unread only. The unread count is `total` of `?unread=true&pageSize=1`. The header bell uses this call; there is no separate count route.
- A second `read` keeps the first `readAt`.

`notification` =
```json
{
  "id": "uuid",
  "type": "APPROVED",
  "docType": "INVOICE",
  "docId": "uuid",
  "message": "INV-20261212-0001 was approved",
  "readAt": null,
  "createdAt": "2026-12-12T03:00:00.000Z"
}
```

## Activity logs (Admin)
| Method | Path | Notes |
| --- | --- | --- |
| GET | /activity-logs | `?page=1&pageSize=20&docType=&docId=&actorId=&from=&to=` -> paged list of `activityLog`, newest first |

ADMIN only (403 otherwise).
- `docType` is `QUOTATION`, `INVOICE` or `RECEIPT`. `docId` and `actorId` are UUIDs. No `status` or `search`.
- `from` and `to` are `YYYY-MM-DD` days in Asia/Bangkok ([D16](DECISIONS.md#d16)): `from` starts at 00:00 Bangkok time, `to` includes its whole day. 400 if `from` is after `to`.
- Empty values mean "not given", as in the other lists.

`activityLog` =
```json
{
  "id": "uuid",
  "action": "REJECT",
  "docType": "QUOTATION",
  "docId": "uuid",
  "docNumber": "Q-20261212-0001",
  "actor": { "id": "uuid", "name": "Admin", "email": "admin@example.com" },
  "details": { "from": "SUBMITTED", "to": "REJECTED", "number": "Q-20261212-0001", "reason": "Wrong price" },
  "createdAt": "2026-12-12T03:00:00.000Z"
}
```
- `action`: CREATE, UPDATE, DELETE, SUBMIT, APPROVE, REJECT, LOGIN, USER_CREATE, USER_UPDATE.
- `docType`, `docId`: null for rows that are not about a document (LOGIN, USER_CREATE, USER_UPDATE).
- `docNumber`: the document's current number, looked up from its table. Null when `docType` is null or the document was deleted (DELETE rows still have the number in `details.number`).
- `details`: JSON or null, as written by the action (see Users and "Edit and delete rules" for the shapes).
- `createdAt`: ISO time in UTC.

## Dashboard ([D28](DECISIONS.md#d28))
| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | /dashboard | Logged in | read-only summary, no query parameters |

- Admin: counts and sums cover every document. USER: only documents they own (`created_by` = their id; a receipt belongs to the invoice owner, [D25](DECISIONS.md#d25)).
- `counts`: number of documents in each status, 0 when there are none.
- `pendingApprovals`: SUBMITTED quotations, invoices and receipts (admin: everyone's; USER: their own waiting for an admin).
- Months are Bangkok months ([D16](DECISIONS.md#d16)). `invoiced` = sum of APPROVED invoice `total` by `issueDate`; `received` = sum of APPROVED receipt `amount` by `paymentDate`.
- `monthly`: always the last 6 months, oldest first, the current month last; a month with nothing is `"0.00"`. `thisMonth` is the same as the last entry.
- `unpaidBalance` (shown as "Unpaid balance"): over APPROVED invoices, the sum of (`total` minus that invoice's APPROVED receipts), each invoice never below 0. Unlike `remainingAmount` ([D25](DECISIONS.md#d25)), DRAFT and SUBMITTED receipts do not count as paid.
- `waitingForApproval`: admin only, the 5 oldest SUBMITTED documents of any type, oldest `submittedAt` first; `[]` when nothing is waiting. **`null` for a USER.** `total` is a receipt's `amount`. `owner` is the document's `createdBy`.

```json
{
  "counts": {
    "quotation": { "DRAFT": 2, "SUBMITTED": 1, "APPROVED": 8, "REJECTED": 0 },
    "invoice": { "DRAFT": 3, "SUBMITTED": 1, "APPROVED": 5, "REJECTED": 0 },
    "receipt": { "DRAFT": 0, "SUBMITTED": 1, "APPROVED": 2, "REJECTED": 0 }
  },
  "pendingApprovals": 3,
  "thisMonth": { "month": "2026-12", "invoiced": "10700.00", "received": "2000.00" },
  "unpaidBalance": "8700.00",
  "monthly": [
    { "month": "2026-07", "invoiced": "0.00", "received": "0.00" },
    { "month": "2026-08", "invoiced": "0.00", "received": "0.00" },
    { "month": "2026-09", "invoiced": "0.00", "received": "0.00" },
    { "month": "2026-10", "invoiced": "0.00", "received": "0.00" },
    { "month": "2026-11", "invoiced": "0.00", "received": "0.00" },
    { "month": "2026-12", "invoiced": "10700.00", "received": "2000.00" }
  ],
  "waitingForApproval": [
    {
      "docType": "INVOICE",
      "id": "uuid",
      "number": "INV-20261212-0001",
      "owner": { "id": "uuid", "name": "Risa" },
      "total": "4280.00",
      "submittedAt": "2026-12-12T03:00:00.000Z"
    }
  ]
}
```

## Company settings
| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | /settings/company | Logged in | used by PDFs |
| PATCH | /settings/company | Admin | fields from schema except `logo_url`; returns the same shape as GET |
| POST | /settings/company/logo | Admin | multipart `file`, PNG or JPG, max 2 MB, returns `{ logoUrl }` |

- GET returns the fields of `company_settings` in camelCase (no `id`), plus `defaultVatRate` (string, e.g. `"7.00"`), `defaultQuoteValidDays` (int) and `updatedAt` (ISO time).
- PATCH: send only the fields to change. A `logoUrl` in the body is a 400; only the logo route sets it ([D23](DECISIONS.md#d23)).
- `templateConfig` is the print template ([D24](DECISIONS.md#d24)):
  - Shape: `{ accentColor: "#12352B", titles: { quotation, invoice, receipt }, showLogo, showBankDetails, showNotes, showSignatures, terms: string | null }`.
  - GET always returns it complete: defaults fill any gap.
  - PATCH takes only the fields to change, and the backend merges them into the stored template. `terms: null` or `""` removes the terms.
  - 400 for: `accentColor` not `#RRGGBB`, or too light for white text on it (contrast below 4.5:1); a title empty or over 30 characters; `terms` over 500 characters; a toggle that is not true or false; an unknown key.
  - `null` is a 400 for every field except `terms`, and so is `templateConfig: null`. A `null` never resets a field to its default; leave the field out to keep it.
  - A title or `terms` with Thai, another non-Latin script or an emoji is a 400, because the PDF font (Poppins) prints them as empty boxes ([D26](DECISIONS.md#d26)).
  - The merge runs in one transaction with the settings row locked, so two admins saving at once both keep their change.
- Changing `templateConfig` does not change approved documents: each keeps the copy saved when it was approved (`templateSnapshot`, [D29](DECISIONS.md#d29)).
- Logo errors: 400 (no file, or not PNG or JPG), 413 (over 2 MB), 502 (storage refused), 503 (storage not configured).

## LINE ([D13](DECISIONS.md#d13))
| Method | Path | Notes |
| --- | --- | --- |
| POST | /line/link-code | Logged in -> 201 `{ code, expiresAt, addFriendUrl }` |
| POST | /line/webhook | Called by LINE directly at the backend URL (not through `/api`). No login. Verify the signature. When a user sends their code, save their LINE user id and reply "Linked". |
| DELETE | /line/link | Logged in -> 204. Clears the user's LINE user id. |

- `code`: 6 characters from `A-Z` and `2-9` without look-alikes (no `0 O 1 I L`). Saved in `users.line_link_code`, with `line_link_expires_at` = now + 10 min. A new request replaces the old code.
- `expiresAt`: when the code stops working (ISO 8601). `addFriendUrl`: `LINE_ADD_FRIEND_URL`, `""` if not set.
- Webhook:
  - The `x-line-signature` header must be the base64 HMAC-SHA256 of the raw body with `LINE_CHANNEL_SECRET`, otherwise 401.
  - With a valid signature the answer is always 200.
  - A text message is trimmed and upper-cased. If it matches an unexpired code, the sender's LINE user id is saved, the code is cleared, and the bot replies "Linked" (reply API).
  - Anything else is ignored.
- `user.lineLinked` (`GET /auth/me`) is true when a LINE user id is saved. The frontend checks it to see when linking is done.
- Sending (internal): on each notification, admins or the owner who linked LINE get the same text as the in-app row, by push (one user) or multicast (several), with `LINE_CHANNEL_ACCESS_TOKEN`.

## Realtime ([D18](DECISIONS.md#d18))
| Method | Path | Notes |
| --- | --- | --- |
| GET | /realtime/token | logged in -> `{ token, expiresAt }`. Supabase token for this user, valid 1 hour. |

- Token claims (the fields inside the token): `sub` = user id, `role` = `authenticated`, `aud` = `authenticated`, `app_role` = `ADMIN` or `USER`, `exp` = 1 hour. Signed with the Supabase JWT signing secret (`SUPABASE_JWT_SECRET`, backend only).
- Topics: `user:<id>` (owner of the document) and `admins` (all admins). Channels are private (`config: { private: true }`).
- Event `changed`, payload `{ docType, id, status }`. The frontend refetches through the API.
  - `docType`: `QUOTATION`, `INVOICE` or `RECEIPT` (uppercase, as in activity logs).
  - `status`: the status after the change (`DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`), or `DELETED` after a delete.
  - Sent after commit on create, update, delete, submit, approve and reject of quotations, invoices and receipts. An admin who owns the document gets it twice (own topic and `admins`).
- The backend sends broadcasts with the Supabase secret key (bypasses RLS) to the owner's topic and to `admins`.
- Frontend: get the token, pass it to the Supabase client before subscribing, and fetch a new one before it expires.
- RLS (row level security: database rules on which rows a user may read) on `realtime.messages` (select, extension `broadcast`): allowed when the topic is `'user:' || auth.jwt()->>'sub'`, or the topic is `admins` and `auth.jwt()->>'app_role' = 'ADMIN'`. No insert policy: clients cannot send.

## Internal: notify(event) ([D17](DECISIONS.md#d17), [D20](DECISIONS.md#d20))
Not an HTTP route. The approval flow calls it inside the transaction.
```ts
type NotifyEvent = {
  action: 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  docType: 'QUOTATION' | 'INVOICE' | 'RECEIPT';
  docId: string;
  docNumber: string;
  actorId: string;   // who did the action
  ownerId: string;   // created_by of the document
  reason?: string;   // for REJECTED
};
// notify(tx, event) writes in-app rows inside the transaction and returns
// a function that starts LINE + email after commit. It is passed to waitUntil
// (from @vercel/functions), which keeps the function alive after the response is sent.
```
Recipients: SUBMITTED -> all active admins. APPROVED or REJECTED -> the owner.

## Health
`GET /health` -> `{ "status": "ok" }`
