# PR1 — Infrastructure foundation

## Objective
Implement integration-plan.md PR1 locally: reproducible CI, accurate project documentation and Vercel configuration preparation. Codex owns remote resources and acceptance.

## Baseline
Windows Git is clean except preexisting untracked docs/integration-plan.md. Baseline diff --check exit 0. WSL Git requires core.autocrlf=true for this CRLF checkout; do not normalize unrelated files. No dependencies installed. Node/npm available at /home/pjh/.nvm/versions/node/v22.22.0/bin (explicit PATH, no interactive startup).

## Allowed paths
.github/workflows/ci.yml, README.md, Back/README.md, Back/package.json, Back/package-lock.json (name metadata only), Back/.nvmrc, Back/vercel.json, Back/scripts/smoke-http.ts, docs/pr1-infrastructure.md. Do not edit this ticket or integration-plan.md.

## Instructions
1. Rename package to hyfe-homepage in package.json and lockfile root metadata. Declare Node 22.x engines and .nvmrc. Preserve all existing scripts and dependency versions.
2. CI at repository root: PR and main push checks, Node 22, npm ci in Back, local DB/storage adapters, CI-only AUTH_SECRET, no live secrets. Run seed, typecheck, existing tests, build, existing smoke and NEW HTTP smoke against built next start. permissions contents: read, bounded job timeout, concurrency cancel outdated runs. Run on every PR/push to main (no paths skip that strands required checks). Use npm cache lockfile path Back/package-lock.json. Do not introduce PR2 migration/vercel-build or PGlite now.
3. Add script smoke:http and scripts/smoke-http.ts: launch built Next server on loopback with isolated port; readiness polling with bounded deadline; verify actual public routes /, /about, /login, /reports and unauthenticated protected API /api/admin/users and /api/member/interviews using code inspection to select correct statuses. Do not follow redirects for authorization checks. Always terminate server in finally; catch early exit; clear actionable failures. No DB/network to production, no mutating requests. Existing smoke stays unchanged.
4. Back/vercel.json: schema and framework nextjs, installCommand npm ci, buildCommand npm run build (migration runner is PR2). Ignore step must use last successful VERCEL_GIT_PREVIOUS_SHA to diff Back changes, with missing/invalid base triggering a build; work from Back cwd. Document Front-only skip and first-deploy build. Do not use HEAD^ HEAD which can miss earlier commits of multi-commit pushes.
5. Root README Korean: Front is design reference; Back only executable app; local setup npm ci/local-only env seed dev; verification exact commands; integration plan link. Back README remove inaccurate 'production unsupported' blanket text; accurately describe CURRENT JSON local and full-snapshot Postgres limitations, no shared prod DB until PR2/cutover; local sample credentials clearly local only. No .env content with live credentials.
6. docs/pr1-infrastructure.md Korean checklist: Root Directory Back, Node22, current build (no migrations yet), dev Neon branch of existing DB independently provisioned, private dedicated dev Blob ONLY development/preview, no prod credentials/no deploy/cutover. Mark remote resources as NOT CREATED/UNVERIFIED, never imply completed setup. Provide explicit expected env names grounded in current code; production adapters unset, local adapters only CI/dev; no new email/photo implementation. Mention Git linkage auto-deploy should only be enabled once authorized/pushed; Codex will update actual remote status.

## Constraints
No feature/UI/repository/schema migration edits. No Front or sibling HYFE_website edits. Preserve preexisting docs. No commit, push, merge, deploy, cloud resources, credential reads, recursive delegation, provider substitution. Only one writer. No npm audit fix/update.

## Acceptance / exact commands (Back cwd)
export PATH=/home/pjh/.nvm/versions/node/v22.22.0/bin:$PATH
export HYFE_DB_ADAPTER=local HYFE_STORAGE_ADAPTER=local AUTH_SECRET=ci-only-pr1-secret
npm ci
npm run seed
npm run typecheck
npm test
npm run build
npm run smoke
npm run smoke:http
git -c core.autocrlf=true diff --check

Record actual exits and failures. Remote provisioning blockers do not excuse incomplete local work.
