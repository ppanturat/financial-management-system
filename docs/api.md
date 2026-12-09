# API contract (draft, review on 10 Dec)

Base URL: `NEXT_PUBLIC_API_URL`. JSON only. Auth header: `Authorization: Bearer <accessToken>`.
Changes go through A only. Swagger at `/docs` must match this file.

## Conventions
- Money is sent as a string with 2 decimals, e.g. `"1070.00"`. Dates are `YYYY-MM-DD`.
- Lists accept `?page=1&pageSize=20&status=&search=` and return `{ "data": [], "total": 0, "page": 1, "pageSize": 20 }`.
- Errors return `{ "statusCode": 400, "message": "text or list", "error": "Bad Request" }`.
- 401 = not logged in, 403 = wrong role or not owner, 404 = not found, 409 = wrong status for this action.
- Users see only their own documents. Admin sees all.

## Auth
| Method | Path | Role | Body / notes |
| --- | --- | --- | --- |
| POST | /auth/login | All | `{ email, password }` -> `{ accessToken, refreshToken, user }` |
| POST | /auth/refresh | All | `{ refreshToken }` -> new pair (old token revoked) |
| POST | /auth/logout | Logged in | `{ refreshToken }` |
| GET | /auth/me | Logged in | -> `user` |

`user` = `{ id, name, email, role, isActive, lineLinked }`

## Users (Admin)
| Method | Path | Body / notes |
| --- | --- | --- |
| GET | /users | list |
| POST | /users | `{ name, email, password, role }` |
| PATCH | /users/:id | `{ name?, email?, role?, isActive?, password? }` |

## Quotations
| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | /quotations | User/Admin | list |
| POST | /quotations | User/Admin | create as DRAFT |
| GET | /quotations/:id | User/Admin | detail with items |
| PATCH | /quotations/:id | Owner | only DRAFT or REJECTED |
| DELETE | /quotations/:id | Owner | only DRAFT or REJECTED |
| PATCH | /quotations/:id/submit | Owner | DRAFT or REJECTED -> SUBMITTED |
| PATCH | /quotations/:id/approve | Admin | SUBMITTED -> APPROVED |
| PATCH | /quotations/:id/reject | Admin | `{ reason }`, SUBMITTED -> REJECTED |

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

Detail response adds: `id, number, status, subtotal, vatAmount, total, items[].lineNo, items[].lineTotal, createdBy {id,name}, approvedBy {id,name} | null, approvedAt, rejectReason, createdAt, updatedAt`.

## Invoices
Same routes and rules as quotations under `/invoices`, plus:
| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| POST | /invoices/from-quotation/:quotationId | Owner of quotation or Admin | quotation must be APPROVED and not invoiced yet |

Body adds `dueDate`, `paymentTerms`, and drops `validUntil`. Response adds `quotationId, quotationNumber, paidAmount`.

## Receipts
Same routes and rules under `/receipts`. Create body:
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
Invoice must be APPROVED. Amount cannot exceed what is left unpaid. Customer is copied from the invoice. Response adds `invoiceNumber`.

## Notifications
| Method | Path | Notes |
| --- | --- | --- |
| GET | /notifications | own, newest first, `?unread=true` |
| PATCH | /notifications/:id/read | |
| PATCH | /notifications/read-all | |

## Activity logs (Admin)
| Method | Path | Notes |
| --- | --- | --- |
| GET | /activity-logs | `?docType=&docId=&actorId=&from=&to=` |

## Company settings
| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | /settings/company | Logged in | used by PDFs |
| PATCH | /settings/company | Admin | fields from schema |
| POST | /settings/company/logo | Admin | multipart `file`, PNG or JPG, max 2 MB, returns `{ logoUrl }` |

## LINE
| Method | Path | Notes |
| --- | --- | --- |
| POST | /line/link-code | logged in user gets `{ code, addFriendUrl }` |
| POST | /line/webhook | LINE calls this. Verify signature. When a user sends their code, save their LINE user id and reply "Linked". |
| DELETE | /line/link | unlink |

## Realtime
Channel `documents`, event `changed`, payload `{ docType, id, status, ownerId }`. Frontend refetches when it sees an id it shows or owns.

## Health
`GET /health` -> `{ "status": "ok" }`
