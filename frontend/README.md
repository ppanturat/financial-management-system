# Frontend

The Next.js app of the Financial Management System. Setup, environment variables and deployment are in the [root README](../README.md). UI rules are in [docs/DESIGN.md](../docs/DESIGN.md).

Run these in `frontend/`:
- `npm ci`: install exactly what `package-lock.json` says (use it instead of `npm install`, see the root README)
- `npm run dev`: dev server at http://localhost:3000 (`/api/*` goes to `BACKEND_URL`)
- `npm run build`: production build
- `npm run lint`: ESLint
- `npm test`: unit and component tests (Vitest and Testing Library); `npm run test:watch` reruns them on save
- `npm run storybook`: Storybook at http://localhost:6006 (mock data, no backend needed)
- `npm run build-storybook`: static Storybook in `storybook-static/`

Where things are:
- `app/`: the pages. `components/`: screens and shared parts, with a `*.stories.tsx` next to each. `components/pdf/`: the three PDFs.
- `lib/api.ts`: the only place that calls the backend. It adds the access token and refreshes it once on a 401. Feature calls are in `lib/<feature>-api.ts`.
