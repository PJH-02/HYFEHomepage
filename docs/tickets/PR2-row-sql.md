# PR2: row-level SQL foundation (authoritative bounded ticket)

## Objective
Replace application snapshot read/modify/save persistence with row SQL and transactions, preserving ALL existing exported repository signatures, board permissions, audit and attachment behavior. This is the first implementation slice of the user's request to finish the complete integration. Do not implement unrelated frontend/schema features in this ticket.

## Baseline / environment
Repo C:\Users\박제형\Desktop\HYFE-website\HYFE_Homepage; WSL /mnt/c/Users/박제형/Desktop/HYFE-website/HYFE_Homepage. Node/npm explicit /home/pjh/.nvm/versions/node/v22.22.0/bin, no shell profiles. WSL requires escalated execution from desktop. Git in WSL needs per-command core.autocrlf=true (CRLF checkout). Branch feat/pr1-infrastructure contains foundation work. Existing 39 tests pass. Front/** is immutable; user requires exact DOM/CSS/interaction preservation in later Next migration.

## Allowed paths
Back/src/lib/db/**, Back/src/lib/recruiting/download-asset.ts, Back/scripts/migrate.ts, Back/scripts/seed.ts, Back/scripts/seed-production.ts, Back/tests/**, Back/package.json, Back/package-lock.json, Back/.gitignore, Back/.env.example, Back/README.md, docs/tickets/PR2-worker-result.md. No app UI, no Front/**, no remote resources, no other tickets. No commits/push/deploy. Do not delegate recursively.

## Architecture / implementation instructions
1. Add @electric-sql/pglite as the local/test SQL adapter. postgres.ts query/transaction facade must run the SAME parameterized Postgres SQL locally and on Neon; lazily create persistent local instance for normal dev and an isolated in-memory instance for tests. Serialize local transactions; never call global queries from a transaction callback (deadlock). Expose one typed queryable client abstraction supporting .query SQL parameters/result.rows; do not depend on PoolClient-only methods in repositories.
2. Ordered SQL migrations in Back/src/lib/db/migrations/ with schema_migrations ledger. Baseline 0001 must preserve existing schema, useful indexes, and old database contents. New installs and already-existing schema both work. Runner wraps each migration + ledger entry in a transaction, rejects changed applied migration checksums, uses a Neon advisory transaction lock to protect concurrent migrations; PGlite serialization handles local concurrency. No live DB access. Local adapter bootstraps migrations automatically; production migrations only explicit npm run migrate. Do not add PR3 member/profile schema in this ticket.
3. Rewrite user-, post-, admin-repository functions to targeted SELECT/INSERT/UPDATE/soft DELETE. Use transactions for mutation plus audit. Never DELETE all tables/reinsert them for an app request. Preserve signatures/semantics; inspect whole files and all call sites. SQL filtering/pagination/counts; preserve the special public team-market report mapping and category defaults/legacy normalization. Atomic n=n+1 for post views, attachment/recruitment downloads. Preserve exactly one active admin via existing unique partial index. Approval must clear rejectedAt/rejectedBy/rejectionReason (known bug) and refuse granting member to existing admin. Audit logs append-only.
4. Snapshot helpers are allowed only as READ adapters for legacy admin/static pages and test fixture setup. Keep loadDemoDatabase() working as SQL read projection for existing pages/tests/smoke. saveDemoDatabase() may reset LOCAL/TEST fixtures explicitly, NEVER Neon/production; throw if remote selected. No production savePostgresDatabase wipe implementation may remain reachable. Remove normal repository and recruiting helper calls to snapshot save. Keep assertSingleAdmin utility and DEFAULT_DEMO_DB_PATH compatibility. Existing tests reset fixtures using saveDemoDatabase(createSeedDatabase()) many times: preserve this for LOCAL/TEST without weakened assertions. Local runtime must not auto-create known demo accounts when an empty DB is loaded; explicit npm run seed provisions local fixtures.
5. Rewrite recruiting/download-asset.ts to atomic targeted SQL read/update. Avoid loading/saving all tables. Existing production seed script already uses SQL: preserve non-destructive behavior, no password resets of existing accounts. Local seed must explicitly refuse production/remote adapters. Preserve local asset placeholder generation.
6. Configure local storage dirs and ignored PGlite files; don't commit generated DB/.next/storage secrets or artifacts. Document HYFE_DB_ADAPTER=local means PGlite and npm run seed. Production missing DATABASE_URL must fail closed at runtime instead of creating demo accounts; CI/build uses explicit local adapter. Do not introduce silent provider/model switches.

## Tests and acceptance
Preserve and run all existing tests (39) with unchanged permission assertions. Add meaningful tests for migration repeatability + rollback/checksum failure, concurrent independent writes surviving, atomic view/download increments, approval after rejection, snapshot save refusing production. No fake/mocked SQL implementation tests; exercise PGlite.

Run from Back with PATH explicitly set and HYFE_DB_ADAPTER=local HYFE_STORAGE_ADAPTER=local AUTH_SECRET=local-pr2-test-secret:
- npm install (only needed dependencies; no update/audit fix)
- npm run seed
- npm run typecheck
- npm test
- npm run build
- npm run smoke
- npm run smoke:http
- git -c core.autocrlf=true diff --check

Record commands with REAL exit codes, provider/model, files changed, blockers in docs/tickets/PR2-worker-result.md. On failure report partial work, do not claim completion. Codex lead reviews and independently accepts.
