# Financial Management System

<!-- C: intro (what the app does, the live links) -->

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

<!-- C: local dev steps (install, run, build, test) -->

<!-- C: seed data -->

<!-- C: test accounts -->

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
