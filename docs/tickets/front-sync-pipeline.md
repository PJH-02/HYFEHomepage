# Front → Fork Sync → Build → Deploy Pipeline

## Goal
Complete the automated, resilient pipeline from `Front/design` (single source of truth for HTML/CSS/JS/images) to fork synchronization (`PJH-02/HYFEHomepage`), Next.js build (`Back`), and Vercel deployment (`Root Directory: Back`).

## Allowed Paths
- `Back/scripts/lib/design-pipeline.ts`
- `Back/scripts/sync-design.ts`
- `Back/scripts/verify-design.ts`
- `Back/scripts/vercel-ignore-build.sh`
- `Back/package.json`
- `Back/.gitignore`
- `Back/tests/front-sync-pipeline.test.ts`
- `.github/workflows/ci.yml`
- `.github/workflows/sync-upstream-front.yml`
- `.github/scripts/sync-upstream-front.sh`
- `README.md`
- `docs/manual-cloud-setup.md`
- `docs/front-team-guide.md`
- `docs/front-sync-architecture.md`
- `docs/manual-vercel-github-setup.md`
- `docs/tickets/front-sync-pipeline.md`
- `docs/tickets/front-sync-pipeline-result.md`

## Invariants
- Never modify `Front/design/*` in the repository; all tests of Front changes must use isolated temporary copies.
- Never access Vercel in a browser or modify production environment variables, database, Blob storage, or domain settings.
- Never print or modify production secrets (`DATABASE_URL`, `AUTH_SECRET`, Blob tokens, mail keys).
- Never weaken authentication, authorization, or test assertions, and never delete or skip existing tests.
- Keep `Back/vercel.json` `ignoreCommand` within 256 characters.
- Preserve existing signup feedback, password toggle, live mismatch notice, 4-team registration (`파생상품`, `퀀트`, `IBD`, `리서치`), and `PENDING_USER` approval flow.

## Verification Commands
Run from `Back/`:
- `npm run prepare:design`
- `npm run typecheck`
- `npm test`
- `npx vitest run tests/integration-features.test.ts` (standalone rerun if needed for 30s Windows I/O check)
- `npm run build`
- `npm run smoke`
