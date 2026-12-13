# Team workflow

## Branches
- `main` is always working and deployed. Only `main` deploys: other branches get no Vercel preview ([D14](DECISIONS.md#d14)).
- Make a branch per piece of work: `a/auth`, `b/invoices`, `c/pdf-quotation`.
- Merge into `main` at least every evening. Small and often beats big and late.

## Starting work
1. `git checkout main` then `git pull`
2. `git checkout -b b/invoices`
3. Open Claude Code in the repo folder with `claude`

## Finishing a piece
1. Build, lint and tests pass (`npm run build`, `npm run lint`, `npm test` in each app you changed, and `npm run test:e2e` in `backend/`).
2. Ask Claude Code: "Commit my changes with a clear message and push this branch."
3. On GitHub, open a pull request into `main`.
4. CI (the automatic checks on GitHub: lint, build and tests) must pass before merge. It runs on every pull request into `main` (`.github/workflows/ci.yml`).
5. A reviews and merges (or B if A is busy).
6. Delete the branch after merging.

## Rules
- Never commit `.env` or any password, key or token.
- Shared files are changed by A only (list in CLAUDE.md).
- If you need an API change, tell A first, and A updates docs/api.md.
- Run `/clear` in Claude Code when you switch to a different task.

## C without Claude Code
- Use free Claude chat. Start each chat by pasting CLAUDE.md and only the files you need.
- Ask for each file complete, then put it in place and push with GitHub Desktop or VS Code.

## Secrets
- Local: `backend/.env` and `frontend/.env.local` (copy from `.env.example`).
- Online: Vercel project > Settings > Environment Variables.
- Share secrets with each other privately, never in the repo.
