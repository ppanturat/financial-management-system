# Database schema

Every table in the Postgres database (hosted on Supabase). Prisma, the database library, defines them in `backend/prisma/schema.prisma` and changes them through migrations in `backend/prisma/migrations/`. Changes go through A only.
- All ids are UUIDs (random unique ids).
- All tables have `created_at` and `updated_at` unless noted.
- Money is `numeric(12,2)`: exact decimals, never floating point.
- Row level security (RLS) is on for every table, with no policies, so only the backend can read or write them.
- In the notes: PK = primary key (the row's id). FK = foreign key (points to a row in another table). `timestamptz` = date and time with time zone, stored in UTC. `jsonb` = a JSON value.

## Enums
- `role`: ADMIN, USER
- `doc_status`: DRAFT, SUBMITTED, APPROVED, REJECTED
- `doc_type`: QUOTATION, INVOICE, RECEIPT
- `payment_method`: BANK_TRANSFER, CASH, CREDIT_CARD

## users
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| name | text | |
| email | text | unique |
| password_hash | text | bcrypt |
| role | role | default USER |
| is_active | bool | default true; inactive users cannot log in |
| line_user_id | text | nullable, set after LINE linking |
| line_link_code | text | nullable, one-time code shown in profile |
| line_link_expires_at | timestamptz | nullable, code expiry (10 min after issue) |

## refresh_tokens
One row per refresh token. A refresh (which replaces the token), logout, a password or role change and deactivation set `revoked_at`.
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| user_id | uuid | FK users |
| token_hash | text | SHA-256 of the token; the token itself is never stored |
| expires_at | timestamptz | |
| revoked_at | timestamptz | nullable |

## company_settings (single row)
| column | type | notes |
| --- | --- | --- |
| id | int | always 1 |
| company_name, address, phone, email, tax_id | text | |
| logo_url | text | Supabase Storage |
| header_text, footer_text | text | nullable |
| bank_name, bank_account_name, bank_account_no, swift_code | text | for invoices |
| finance_email | text | for invoice notes |
| default_vat_rate | numeric(5,2) | default 7.00 |
| default_quote_valid_days | int | default 30 |
| template_config | jsonb | default `{}`. Print template options ([D24](DECISIONS.md#d24)): `accentColor`, `titles`, `showLogo`, `showBankDetails`, `showNotes`, `showSignatures`, `terms`. `{}` = built-in look. |

## document_counters
Gives each document its number (`Q-`, `INV-` or `RC-`, the Bangkok date, then a 4-digit count that starts again each day).
| column | type | notes |
| --- | --- | --- |
| doc_type | doc_type | PK part |
| date | date | PK part |
| last_number | int | the last number given out that day; raised by one in the same transaction that creates the document |

## Shared customer and approval columns
Quotations, invoices and receipts all have:
- `customer_name`, `customer_address`, `customer_contact`, `customer_tax_id` (text; nullable except name)
- `status` (doc_status, default DRAFT), `created_by` (FK users)
- `submitted_at`, `approved_by` (FK users), `approved_at`, `rejected_by`, `rejected_at`, `reject_reason` (all nullable)
- `template_snapshot` (jsonb, nullable): a complete copy of `company_settings.template_config`, saved on approve ([D29](DECISIONS.md#d29)). Null until approved. Documents that were already APPROVED on 13 Dec were backfilled with the template of that day.

## quotations
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| number | text | unique, Q-YYYYMMDD-#### |
| issue_date | date | |
| valid_until | date | |
| notes | text | nullable |
| subtotal, vat_rate, vat_amount, total | numeric | calculated by backend |
| + shared columns | | |

## invoices
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| number | text | unique, INV-YYYYMMDD-#### |
| quotation_id | uuid | nullable, FK quotations, indexed (not unique, [D22](DECISIONS.md#d22)) |
| issue_date | date | |
| due_date | date | |
| payment_terms | text | e.g. "Within 15 days" |
| notes | text | nullable |
| subtotal, vat_rate, vat_amount, total | numeric | calculated by backend |
| + shared columns | | |

## document_items
One table for quotation and invoice lines.
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| quotation_id | uuid | nullable FK |
| invoice_id | uuid | nullable FK |
| line_no | int | |
| description | text | |
| quantity | numeric(12,2) | > 0 |
| unit_price | numeric(12,2) | >= 0 |
| line_total | numeric(12,2) | quantity x unit_price |
Check: exactly one of `quotation_id` or `invoice_id` is set.

## receipts
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| number | text | unique, RC-YYYYMMDD-#### |
| invoice_id | uuid | FK invoices, required |
| receipt_date | date | |
| payment_date | date | |
| amount | numeric(12,2) | > 0 |
| payment_method | payment_method | |
| transaction_ref | text | nullable |
| received_by | text | nullable, printed name |
| + shared columns | | customer copied from invoice |

## notifications
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| user_id | uuid | FK users, recipient |
| type | text | SUBMITTED, APPROVED, REJECTED |
| doc_type | doc_type | |
| doc_id | uuid | |
| message | text | |
| read_at | timestamptz | nullable |

## activity_logs (no updated_at)
| column | type | notes |
| --- | --- | --- |
| id | uuid | PK |
| actor_id | uuid | FK users |
| action | text | CREATE, UPDATE, DELETE, SUBMIT, APPROVE, REJECT, LOGIN, USER_CREATE, USER_UPDATE |
| doc_type | doc_type | nullable |
| doc_id | uuid | nullable |
| details | jsonb | nullable, e.g. old and new status, reason |
| created_at | timestamptz | |
