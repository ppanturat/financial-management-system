# Architecture diagrams

Six pictures of FMS, drawn from the code on `main`. GitHub renders them from the Mermaid text below. [TECHNICAL.md](TECHNICAL.md) explains each one in words.

1. [System](#1-system): the parts and how they talk.
2. [Data model](#2-data-model): the tables and how they connect.
3. [Login and token refresh](#3-login-and-token-refresh): how a user stays logged in.
4. [Document status](#4-document-status): how a quotation, invoice or receipt moves to approval.
5. [CI and deploy pipeline](#5-ci-and-deploy-pipeline): how a change goes live.
6. [From quotation to receipt](#6-from-quotation-to-receipt): the main business flow.

## 1. System

Who talks to whom. Solid arrows are requests. The browser only calls the frontend's address; the frontend forwards `/api/*` to the backend ([D12](DECISIONS.md#d12)). The three Vercel projects are built from the same GitHub repository, and only `main` deploys ([D14](DECISIONS.md#d14)).

```mermaid
flowchart LR
  browser([Browser])
  github[GitHub repo]

  subgraph vercel["Vercel (region sin1)"]
    fe["fms-frontend<br/>Next.js"]
    be["fms-backend<br/>NestJS serverless function"]
    sbk["fms-storybook<br/>static site, mock data"]
  end

  subgraph supabase["Supabase (Singapore)"]
    db[("Postgres")]
    storage["Storage<br/>bucket company-assets"]
    rt["Realtime"]
  end

  smtp["Gmail SMTP"]
  line["LINE Messaging API"]

  browser -->|"pages and /api/*"| fe
  fe -->|"rewrite /api/* to the backend"| be
  be -->|"Prisma over the pooler, port 6543"| db
  be -->|"logo upload"| storage
  browser -->|"logo image (public URL)"| storage
  browser -->|"GET /realtime/token via /api"| fe
  be -->|"broadcast: ids and status"| rt
  rt -->|"websocket, private topics"| browser
  be -->|"notification email"| smtp
  be -->|"push message"| line
  line -->|"POST /line/webhook (direct)"| be
  browser -.->|"development only"| sbk
  github -->|"push to main builds all three"| vercel
```

| Arrow | Where in the code |
| --- | --- |
| Rewrite `/api/*` | `frontend/next.config.ts` |
| Prisma to Postgres | `backend/src/prisma/prisma.service.ts` (`DATABASE_URL`). Migrations use `DIRECT_URL` (`prisma.config.ts`). |
| Logo upload | `backend/src/settings/logo-storage.ts` ([D23](DECISIONS.md#d23)) |
| Broadcast | `backend/src/realtime/realtime.service.ts`, called after each document change ([D18](DECISIONS.md#d18)) |
| Websocket | `frontend/lib/realtime.ts` |
| Email and LINE push | `backend/src/notifications/email.ts` and `line.ts`, started after commit ([D17](DECISIONS.md#d17)) |
| LINE webhook | `backend/src/line/line.controller.ts` ([D13](DECISIONS.md#d13)) |

## 2. Data model

The main tables, their keys and how they connect. Columns are left out except keys and a few that explain a link; [schema.md](schema.md) lists them all.

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "has"
  users ||--o{ quotations : "creates"
  users ||--o{ invoices : "creates"
  users ||--o{ receipts : "owns"
  users ||--o{ notifications : "receives"
  users ||--o{ activity_logs : "acts in"
  quotations |o--o{ invoices : "is billed by"
  quotations |o--o{ document_items : "has"
  invoices |o--o{ document_items : "has"
  invoices ||--o{ receipts : "is paid by"

  users {
    uuid id PK
    text email UK
    role role "ADMIN or USER"
    boolean is_active
    text line_user_id "null until LINE is linked"
  }
  refresh_tokens {
    uuid id PK
    uuid user_id FK
    text token_hash "SHA-256 of the token"
    timestamptz expires_at
    timestamptz revoked_at
  }
  quotations {
    uuid id PK
    text number UK "Q-YYYYMMDD-####"
    doc_status status
    uuid created_by FK
    uuid approved_by FK
    uuid rejected_by FK
    jsonb template_snapshot "set on approve"
  }
  invoices {
    uuid id PK
    text number UK "INV-YYYYMMDD-####"
    uuid quotation_id FK "null if made directly"
    doc_status status
    uuid created_by FK
    jsonb template_snapshot "set on approve"
  }
  document_items {
    uuid id PK
    uuid quotation_id FK "one of the two is set"
    uuid invoice_id FK "one of the two is set"
    int line_no
    numeric line_total
  }
  receipts {
    uuid id PK
    text number UK "RC-YYYYMMDD-####"
    uuid invoice_id FK
    numeric amount
    doc_status status
    uuid created_by FK "the invoice owner"
    jsonb template_snapshot "set on approve"
  }
  notifications {
    uuid id PK
    uuid user_id FK
    doc_type doc_type
    uuid doc_id "no foreign key"
    timestamptz read_at
  }
  activity_logs {
    uuid id PK
    uuid actor_id FK
    text action "CREATE, SUBMIT, APPROVE, LOGIN and more"
    doc_type doc_type
    uuid doc_id "no foreign key"
  }
  company_settings {
    int id PK "always 1"
    numeric default_vat_rate
    jsonb template_config "the print template"
  }
  document_counters {
    doc_type doc_type PK
    date date PK "Bangkok day"
    int last_number
  }
```

Notes:
- `quotations`, `invoices` and `receipts` also link to `users` through `approved_by` and `rejected_by`. Only the `created_by` link is drawn, to keep the picture readable.
- `notifications` and `activity_logs` point to a document with `doc_type` plus `doc_id`, not a foreign key, because the id can belong to any of the three tables.
- `company_settings` (one row) and `document_counters` have no links. The backend reads them inside transactions.
- Row level security is on for every table, with no policies, so only the backend can read them.

## 3. Login and token refresh

How a user logs in, how an expired access token is replaced without the user noticing, and how a page reload restores the session ([D12](DECISIONS.md#d12)). The Next.js rewrite in the middle is left out: every call below goes through `/api`.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant B as Browser (AuthProvider, api())
  participant A as Backend (NestJS)
  participant D as Postgres

  Note over U,D: Login
  U->>B: email and password
  B->>A: POST /auth/login
  A->>D: find user, bcrypt compare
  alt wrong email or password
    A-->>B: 401
  else user is inactive
    A-->>B: 403 Account disabled
  else OK
    A->>D: save refresh token hash, write LOGIN activity log
    A-->>B: 200 { accessToken, user } and Set-Cookie refresh_token (httpOnly, 7 days)
    B->>B: keep accessToken in memory only
  end

  Note over U,D: Normal call
  B->>A: GET /quotation, Authorization: Bearer accessToken
  A->>A: JwtAuthGuard checks the signature and expiry (no database)
  A-->>B: 200

  Note over U,D: Access token expired after 15 minutes
  B->>A: GET /quotation with the old token
  A-->>B: 401
  B->>A: POST /auth/refresh (the cookie is sent automatically)
  A->>D: find the token by hash, check not revoked or expired and user active
  A->>D: revoke the old token, save a new one (rotation)
  A-->>B: 200 { accessToken, user } and Set-Cookie with the new refresh token
  B->>A: GET /quotation again with the new token
  A-->>B: 200

  Note over U,D: Page reload (the in-memory token is gone)
  B->>A: POST /auth/refresh
  alt cookie valid
    A-->>B: 200, user stays logged in
  else missing, expired or already used
    A-->>B: 401, cookie cleared
    B->>U: go to /login
  end
```

Details:
- If several calls get 401 at once, they share one refresh request (`refreshSession()` in `frontend/lib/api.ts`).
- If the refresh fails because the server cannot be reached, the user stays on the page with an error and a retry button. They are not logged out.
- Logout (`POST /auth/logout`) revokes the refresh token and clears the cookie.

## 4. Document status

The same rules apply to quotations, invoices and receipts. They are defined once, in `TRANSITIONS` (`backend/src/common/approval.ts`) ([D7](DECISIONS.md#d7)).

```mermaid
stateDiagram-v2
  [*] --> DRAFT: Owner creates
  DRAFT --> DRAFT: Owner edits
  DRAFT --> SUBMITTED: Owner submits
  SUBMITTED --> APPROVED: Admin approves
  SUBMITTED --> REJECTED: Admin rejects with a reason
  REJECTED --> REJECTED: Owner edits
  REJECTED --> SUBMITTED: Owner submits again
  DRAFT --> [*]: Owner deletes
  REJECTED --> [*]: Owner deletes

  note right of APPROVED
    Locked. Nobody can edit or delete it.
    Keeps its template snapshot.
  end note
```

What each move does, besides changing the status. Every move runs in one transaction with an `activity_logs` row, and is followed by a realtime broadcast after commit.

| Move | Who | Also |
| --- | --- | --- |
| Create | Owner. For a receipt, the owner is the invoice owner ([D25](DECISIONS.md#d25)). | Takes the next number. Invoices and receipts check their cap ([D22](DECISIONS.md#d22), [D9](DECISIONS.md#d9)). |
| Edit | Owner, in DRAFT or REJECTED | Recalculates totals. Caps checked again. |
| Delete | Owner, in DRAFT or REJECTED | Removes the document and its items. |
| Submit | Owner, from DRAFT or REJECTED | Clears the old rejection. Caps checked again when resubmitting from REJECTED. Notifies all Admins. |
| Approve | Admin, from SUBMITTED | Saves the template snapshot ([D29](DECISIONS.md#d29)). Notifies the owner. |
| Reject | Admin, from SUBMITTED | Saves the reason. Notifies the owner. |

A move from any other status is a 409. If two Admins act on the same document at once, the status update only applies while the status is still SUBMITTED, so the second one gets 409.

## 5. CI and deploy pipeline

How a change reaches the live site. Migrations are a manual step.

```mermaid
flowchart LR
  pr["Pull request into main"] --> ci["GitHub Actions CI<br/>frontend and backend: npm ci, lint, build, tests<br/>backend also: e2e tests, Docker build"]
  ci -->|"green"| merge["Merge into main"]
  merge --> deploy["Vercel builds and deploys<br/>fms-frontend, fms-backend, fms-storybook"]
  merge -.->|"only when there is a new migration"| migrate["A person runs<br/>npm run db:migrate"]
  migrate --> db[("Supabase Postgres")]
```

## 6. From quotation to receipt

The main business flow and its two limits ([D22](DECISIONS.md#d22), [D9](DECISIONS.md#d9)).

```mermaid
flowchart TD
  q["Quotation"] -->|"Admin approves"| qa["Approved quotation"]
  qa -->|"full copy or a percentage"| inv["Invoice"]
  direct["Created directly"] --> inv
  inv -->|"Admin approves"| ia["Approved invoice"]
  ia -->|"record a payment"| rc["Receipt"]
  rc -->|"Admin approves"| ra["Approved receipt"]
  cap1["Limit: subtotals of a quotation's invoices that are not rejected<br/>cannot exceed the quotation subtotal"] -.- inv
  cap2["Limit: an invoice's receipts that are not rejected<br/>cannot exceed the invoice total"] -.- rc
```
