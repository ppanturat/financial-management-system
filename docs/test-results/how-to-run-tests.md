```bash
# one-time: install both apps
(cd backend && npm ci) && (cd frontend && npm ci)

# run every automated check and overwrite docs/test-results/latest.md
cd backend
npm run test:report
```

Each run overwrites `docs/test-results/latest.md` and adds one line to `docs/test-results/history.csv`.

**With the role check** (the User/Admin API check). Start the backend first with sample data loaded (`npm run db:seed:sample`), then run:

```bash
npm run test:report -- --roles
```

If the backend is not on port 3001, add `--roles-url=https://<backend-url>`.

**Other options**

```bash
npm run test:report -- --only=backend      # backend only (frontend's last numbers are kept)
npm run test:report -- --only=frontend     # frontend only
npm run test:report -- --no-write          # print the summary, change no files
```