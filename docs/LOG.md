# Project log

What happened and why, so anyone can catch up. Newest first. One short entry per day, written by whoever opens the evening PR. Refer to decisions by ID (docs/DECISIONS.md).

## 2026-12-10 (Thu)
- Repo created with docs/ and CLAUDE.md (no app code yet).
- Team meeting. Roles: A = Dear (lead), B = Risa, C = P.
  - Confirmed as proposed: D1-D7, D9-D11, D13, D14.
  - Decided: D8 (Admin may approve own documents), D15 (lock the invoice row for receipts), D16 (Bangkok business dates), D18 (private realtime channel).
  - Proposed, waiting for A: D12 (refresh token in an httpOnly cookie), D17 (LINE and email after the response; changes D11), D18 rollout.
- Added docs/DECISIONS.md and docs/LOG.md (B).
- PR #1 (decisions, log) merged by B.
- PLAN.md reorganized by person; CLAUDE.md Ownership now points to it. Original assignment moved to docs/assignment/. Open: D20 (notifications module owner) (B).
- Next: A scaffolds frontend/ and backend/ and deploys; B tests a deploy and sketches invoice and receipt screens; C sets up the LINE OA and email sender.
