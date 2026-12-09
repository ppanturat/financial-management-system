# Team workflow

## Branches
- `main` is always working and deployed.
- Make a branch per piece of work: `a/auth`, `b/invoices`, `c/pdf-quotation`.
- Merge into `main` at least every evening. Small and often beats big and late.

## Starting work
1. `git checkout main` then `git pull`
2. `git checkout -b b/invoices`
3. Open Claude Code in the repo folder with `claude`

## Finishing a piece
1. Build and lint pass.
2. Ask Claude Code: "Commit my changes with a clear message and push this branch."
3. On GitHub, open a pull request into `main`. A reviews and merges (or B if A is busy).
4. Delete the branch after merging.

## Rules
- Never commit `.env` or any password, key or token.
- Shared files (Prisma schema, auth, layout, `lib/api.ts` base, docs/schema.md, docs/api.md) are changed by A only.
- If you need an API change, tell A first, and A updates docs/api.md.
- Run `/clear` in Claude Code when you switch to a different task.

## C without Claude Code
- Use free Claude chat. Start each chat by pasting CLAUDE.md and only the files you need.
- Ask for each file complete, then put it in place and push with GitHub Desktop or VS Code.

## Secrets
- Local: `backend/.env` and `frontend/.env.local` (copy from `.env.example`).
- Online: Vercel project > Settings > Environment Variables.
- Share secrets with each other privately, never in the repo.
