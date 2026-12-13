# Financial Management System

A web app for creating **quotations, invoices and receipts**, with approvals, notifications, user roles and A4 PDF printing. It is the test project for our cooperative senior project.

- Live app: https://fms-frontend-bbtea.vercel.app
- Live API and Swagger docs: https://fms-backend-bbtea.vercel.app/docs
- Frontend: Next.js (App Router, TypeScript, Tailwind) in `frontend/`. Backend: NestJS (TypeScript) in `backend/`. Database: Supabase Postgres through Prisma.

What it does:
- A **User** creates quotations, invoices (directly, or from an approved quotation) and receipts (from an approved invoice), edits them while they are DRAFT or REJECTED, and submits them.
- An **Admin** sees everything, approves or rejects submitted documents (a rejection needs a reason), manages users and the company profile, and reads the activity log.
- Approved documents are locked. Totals and VAT are calculated only in the backend.
- Submit, approve and reject send notifications in the app, by LINE and by email, and the lists update live.
- Every document prints as an A4 PDF. An Admin can change the colour, titles and sections of the print template under "Print template".

Where to read more: `docs/api.md` (every endpoint, rules and error codes), `docs/schema.md` (tables), `docs/templates.md` (print layouts), `docs/DESIGN.md` (UI rules), `docs/DECISIONS.md` (why things are the way they are) and `docs/test-results/latest.md` (the last test run).

## Setup guide

This section covers the infrastructure: environment variables, Supabase, LINE and Vercel. Real values are never committed. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`, then fill them in.

### 1. Environment variables

**Backend** (`backend/.env`; on Vercel, the fms-backend project)

| Variable | What it is | Where to get it | Secret |
| --- | --- | --- | --- |
| `NODE_ENV` | `development` locally. | Vercel sets `production` itself. | No |
| `PORT` | Local port, `3001`. | Not needed on Vercel. | No |
| `FRONTEND_URL` | Allowed CORS origin, for local development only (`http://localhost:3000`). Not used in production. | Not needed on Vercel. | No |
| `DATABASE_URL` | Pooled Postgres connection, used by the app (transaction pooler, port 6543). No `?pgbouncer=true`. | Supabase > Connect > Transaction pooler. | Yes |
| `DIRECT_URL` | Direct connection (port 5432), for migrations and the seed only. | Supabase > Connect > Session pooler. | Yes |
| `JWT_ACCESS_SECRET` | Signs the 15-minute access tokens. | Make a long random value: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` | Yes |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | The first ADMIN account, made by `npm run db:seed`. | You choose. Local only, not needed on Vercel. | Password: yes |
| `SEED_SAMPLE_PASSWORD` | Password of the three sample accounts made by `npm run db:seed:sample`. Optional (default `Sample-Pass-123`). | You choose. Local or demo database only. | Yes |
| `SUPABASE_URL` | Project URL, used for the logo upload and realtime broadcasts. | Supabase > Project Settings > API. | No |
| `SUPABASE_SECRET_KEY` | Secret key (`sb_secret_...`). It bypasses RLS, so keep it in the backend only. | Supabase > Project Settings > API Keys. | Yes |
| `SUPABASE_JWT_SECRET` | Signs the realtime tokens (`GET /realtime/token`). | Supabase > Project Settings > JWT Keys > Legacy JWT Secret. | Yes |
| `SUPABASE_PUBLISHABLE_KEY` | Public key (`sb_publishable_...`), only for the dev script `npm run realtime:listen`. The app does not read it. | Supabase > Project Settings > API Keys. Not needed on Vercel. | No |
| `SMTP_HOST`, `SMTP_PORT` | Mail server: `smtp.gmail.com` and `465`. | Fixed values for Gmail. | No |
| `SMTP_USER` | The Gmail address that sends the emails. | The team's Gmail account. | No |
| `SMTP_PASS` | Gmail app password, typed without spaces. | Google Account > Security > 2-Step Verification (must be on) > App passwords. | Yes |
| `MAIL_FROM` | The sender shown in emails. Defaults to `SMTP_USER`. | You choose. | No |
| `APP_URL` | Frontend URL, used for the document link in emails. | Local: `http://localhost:3000`. Vercel: the fms-frontend URL. | No |
| `LINE_CHANNEL_SECRET` | Checks the webhook signature. | LINE Developers console > your channel > Basic settings. | Yes |
| `LINE_CHANNEL_ACCESS_TOKEN` | Sends LINE messages (push and multicast). | LINE Developers console > Messaging API > Channel access token (long-lived) > Issue. | Yes |
| `LINE_ADD_FRIEND_URL` | Add-friend link shown next to the link code, e.g. `https://lin.ee/xxxx`. | LINE Official Account Manager > Add friends. | No |

Without the SMTP values, no email is sent. Without the LINE token, LINE sends fail and are logged. Without the storage values, the logo upload fails. Everything else still works.

**Frontend** (`frontend/.env.local`; on Vercel, the fms-frontend project)

| Variable | What it is | Where to get it | Secret |
| --- | --- | --- | --- |
| `BACKEND_URL` | Where `/api/*` is forwarded, on the server only. | Local: `http://localhost:3001`. Vercel: the fms-backend URL. | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, for live updates. | Supabase > Project Settings > API. | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_...`), never the secret key. | Supabase > Project Settings > API Keys. | No |

The `NEXT_PUBLIC_` values are read when the app is built, so rebuild or redeploy after changing them. Without them, pages do not update by themselves. For Docker, put them in a `.env` file at the repo root (see "Run with Docker").

### 2. Supabase
1. Make a project in the Singapore region.
2. Apply the migrations from `backend/`: `npm run db:migrate`. It uses `DIRECT_URL`. The migrations turn on row level security on every table and add the realtime policies.
3. Storage: make a bucket named `company-assets` with Public on, a 2 MB file size limit, and allowed MIME types `image/png` and `image/jpeg`. Add no policies: the backend uploads with the secret key.
4. Realtime > Settings: turn off "Allow public access", so only private channels work.

### 3. LINE
1. In the LINE Developers console, make a Messaging API channel for the LINE Official Account.
2. Copy the channel secret (Basic settings) to `LINE_CHANNEL_SECRET`. Issue a long-lived channel access token (Messaging API tab) and copy it to `LINE_CHANNEL_ACCESS_TOKEN`.
3. Copy the add-friend link from LINE Official Account Manager to `LINE_ADD_FRIEND_URL`.
4. Messaging API tab: set the webhook URL to `<backend URL>/line/webhook`. Use the backend URL itself, not the frontend's `/api`. Turn on "Use webhook".
5. In LINE Official Account Manager > Response settings, turn off auto-response and response hours, so the bot's own replies do not get in the way of linking.

### 4. Vercel
- Three projects. The app projects use the function region `sin1`:
  - fms-backend: root directory `backend`. Add every backend variable above except `NODE_ENV`, `PORT`, `FRONTEND_URL`, `SEED_*` and `SUPABASE_PUBLISHABLE_KEY`. Set `APP_URL` to the frontend URL.
  - fms-frontend: root directory `frontend`. Add `BACKEND_URL` (the backend URL), `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
  - fms-storybook (static, https://fms-storybook.vercel.app): root directory `frontend`, build command `npm run build-storybook`, output directory `storybook-static`. No environment variables.
- Only `main` deploys ([D14](docs/DECISIONS.md#d14)). Each project has an Ignored Build Step (Settings > Git) that skips every other branch, added after we hit the limit of 100 deployments a day on 13 Dec.
- Redeploy after changing any variable. A running deployment does not pick up new values.
- Migrations are not run on deploy. Run `npm run db:migrate` from `backend/` after merging a new migration.

### 5. Local development
- Some networks, such as eduroam, block the Postgres ports: the connection opens, then nothing comes back. Use a phone hotspot for local database work.
- In `frontend/.env.local`, set `BACKEND_URL=http://localhost:3001`. Run the backend on port 3001 and the frontend on port 3000.

### 6. Get the code, create the tables and run it

You need Node.js 22 (20.9 or newer works), Git and the Supabase project from step 2.

```bash
git clone https://github.com/ppanturat/financial-management-system.git
cd financial-management-system
cd backend  && npm install && cd ..    # also generates the Prisma client
cd frontend && npm install && cd ..
```

Fill in `backend/.env` and `frontend/.env.local` (step 1), then in `backend/`:

```bash
npm run db:migrate        # creates the tables (uses DIRECT_URL)
npm run db:seed           # creates the first admin and an empty company profile
```

Run the app in two terminals:

```bash
# terminal 1: backend -> http://localhost:3001 (Swagger: http://localhost:3001/docs)
cd backend && npm run start:dev

# terminal 2: frontend -> http://localhost:3000
cd frontend && npm run dev
```

Open http://localhost:3000 and sign in with the first admin (`SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`) or a sample account below.

**Checks** (run each in `backend/` or `frontend/`):

| What | Command |
| --- | --- |
| Lint | `npm run lint` |
| Build | `npm run build` |
| Unit tests (backend), unit and component tests (frontend) | `npm test` |
| Backend end-to-end tests (real HTTP, database stubbed) | `npm run test:e2e` |
| Role check (User and Admin against a running backend with sample data) | backend `npm run check:roles` |
| Click-through test on the live site as Admin and User | [docs/LIVE-CHECKS.md](docs/LIVE-CHECKS.md) |
| Everything above in one go, written to `docs/test-results/` | `npm run test:report` (add `-- --roles` for the role check) |

GitHub Actions runs lint, build and the tests (backend unit and e2e, frontend unit) on every pull request into `main`. `docs/test-results/latest.md` holds the last full run and `history.csv` one line per run. The Swagger docs are at `/docs` on the backend; the test `backend/test/swagger.e2e-spec.ts` fails if a route has no summary or misses its error answers.

### 7. Sample data (optional)

For demos and testing. In `backend/`, after `npm run db:seed`:

```bash
npm run db:seed:sample          # demo users and documents in every status
npm run db:seed:sample:reset    # delete the sample documents and make them again
```

- It creates 6 quotations, 5 invoices and 5 receipts, owned by the two sample users, with activity log rows and notifications for every step. A filled-in company profile is added only if the profile is still empty.
- Every status appears: DRAFT, SUBMITTED, APPROVED and REJECTED (rejected ones have a reason).
- One quotation is split into two invoices (40% and 60%, [D22](docs/DECISIONS.md#d22)). One invoice has four receipts: approved, submitted, rejected and draft.
- Running it twice does nothing. `reset` removes only documents made by the sample users.
- The sample password comes from `SEED_SAMPLE_PASSWORD` (default `Sample-Pass-123`). Use it on a test or demo database only.

### 8. Test accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `SEED_ADMIN_EMAIL` | `SEED_ADMIN_PASSWORD` |
| Admin | `somying@sample.example` | `Sample-Pass-123` |
| User | `somchai@sample.example` | `Sample-Pass-123` |
| User | `malee@sample.example` | `Sample-Pass-123` |

Sign in as a User to see only your own documents. Sign in as an Admin to see everything, approve or reject, and open Users, Activity logs, Company settings and Print template.

`npm run check:roles` in `backend/` signs in as these accounts and checks what each role may and may not do. It creates a few documents named "Role Check Co." (approved ones are locked), so run it on a test or demo database only.

### 9. Troubleshooting

| Problem | What to do |
| --- | --- |
| `Cannot find type definition file for 'node'` or `'vitest/globals'` in VS Code | Dependencies are missing. Run `npm install` in that folder, then restart the TypeScript server. |
| Database connection times out on university Wi-Fi | The network blocks Postgres. Use a phone hotspot. |
| `Failed to fetch ... from Google Fonts` during `npm run build` | The network blocks Google Fonts. Use another network. |
| Login works but pages show "couldn't load" | The backend is not running, or `BACKEND_URL` is wrong. |
| `npm run db:seed:sample` says admin not found | Run `npm run db:seed` first. |
| Logo upload returns 503 | `SUPABASE_URL` or `SUPABASE_SECRET_KEY` is missing in the backend environment. |
| A merge changed `package-lock.json` for no reason | Install with `npm ci`. Use `npm install <package>` only to add a package on purpose. |

## Storybook

Storybook shows every screen, every shared component and the 3 PDFs (quotation, invoice, receipt) on mock data ([D30](docs/DECISIONS.md#d30)). It needs no backend and no login: the stories answer `/api/*` in the browser with mock data from `frontend/.storybook/mocks/`.
- Live: https://fms-storybook.vercel.app
- Run it locally:
  ```bash
  cd frontend
  npm install
  npm run storybook
  ```
  Then open http://localhost:6006.
- Controls: change the props and mock data live, such as the role, the status, loading, error or empty, amounts, text and the print template options. The screen reloads with them.
- Actions: every click and callback, every mock API call and every navigation (link click, router push or replace) is logged with its URL.
- Static build: `npm run build-storybook` (writes `frontend/storybook-static/`, which git ignores). It is not part of `npm run build`.

Adding stories:
- Add a story as `<component>.stories.tsx` next to the component. Set `parameters.app: "shell"` to show it inside the logged-in layout, `parameters.user` for the logged-in user, and `parameters.api` for its mock routes. The existing stories show how.
- Take props and mock data from args, so Controls can change them.
- Type-check the stories: `npx tsc -p .storybook` (the app's `tsconfig.json` leaves them out).

## Run with Docker

Runs the backend and frontend in containers. The database stays on Supabase, so there is no database container.

1. Copy `backend/.env.example` to `backend/.env` and fill it in.
2. Optional, for live updates: put `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in a `.env` file at the repo root. They are read when the frontend image is built, so rebuild after changing them.
3. From the repo root, run `docker compose up --build`.
4. Open http://localhost:3000. The backend is at http://localhost:3001, with Swagger at http://localhost:3001/docs.

Notes:
- Migrations are not run on start. Apply them from `backend/` with `npm run db:migrate`.
- The refresh cookie is `Secure`. Chrome and Firefox accept it on `http://localhost`, but Safari does not, so use Chrome or Firefox.
