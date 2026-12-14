# Backend

The NestJS API of the Financial Management System. Setup, environment variables and deployment are in the [root README](../README.md). The API contract is [docs/api.md](../docs/api.md) and the tables are in [docs/schema.md](../docs/schema.md).

Run these in `backend/`:
- `npm ci`: install exactly what `package-lock.json` says, and generate the Prisma client (use it instead of `npm install`, see the root README)
- `npm run start:dev`: API at http://localhost:3001, Swagger docs at http://localhost:3001/docs
- `npm run build`: production build (also generates the Prisma client)
- `npm run lint`: oxlint
- `npm test`: unit tests (Vitest)
- `npm run test:e2e`: end-to-end tests over real HTTP, with the database stubbed
- `npm run db:migrate`: apply the migrations (uses `DIRECT_URL`)
- `npm run db:migrate:dev -- --name <name>`: make a new migration
- `npm run db:seed`: the first admin and an empty company profile
- `npm run db:seed:sample`: demo users and documents (test or demo database only)
- `npm run check:roles`: checks what a User and an Admin may do, against a running backend with the sample data
