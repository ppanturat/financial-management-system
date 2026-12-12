# Financial Management System

<!-- C: the full setup guide goes here, above "Run with Docker". -->

## Run with Docker

Runs the backend and frontend in containers. The database stays on Supabase, so there is no database container.

1. Copy `backend/.env.example` to `backend/.env` and fill it in.
2. Optional, for live updates: put `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in a `.env` file at the repo root. They are read when the frontend image is built, so rebuild after changing them.
3. From the repo root, run `docker compose up --build`.
4. Open http://localhost:3000. The backend is at http://localhost:3001, with Swagger at http://localhost:3001/docs.

Notes:
- Migrations are not run on start. Apply them from `backend/` with `npm run db:migrate`.
- The refresh cookie is `Secure`. Chrome and Firefox accept it on `http://localhost`, but Safari does not, so use Chrome or Firefox.
