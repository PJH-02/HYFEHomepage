# User-operated Vercel configuration and cutover

This work changes code only. No deployment or production migration has been run. The old application remains untouched. All cloud steps below are performed by the user.

## Project

- Connect the forked `PJH-02/HYFEHomepage` repository and the reviewed production branch (`main`).
- Root Directory: `Back`; framework: Next.js; Node: 22.x; install: `npm ci`; build: `npm run vercel-build`; ignore: `bash scripts/vercel-ignore-build.sh`.
- Enable **"Include source files outside of the Root Directory in the Build Step"** so `npm run prepare:design` inside `vercel-build` can read `../Front/design`. See [manual-vercel-github-setup.md](manual-vercel-github-setup.md) for the full Vercel & GitHub checklist.
- The build applies checksum-verified SQL migrations under a PostgreSQL advisory lock, then builds Next.js. It never seeds demo accounts.
- Preview should use a development Neon branch and separate private Blob store. Keep preview credentials out of production.

## Environment variables

Configure `DATABASE_URL`, a strong random `AUTH_SECRET`, `COOKIE_NAME=hyfe_session`, and the canonical HTTPS `APP_BASE_URL`. Use the intended Neon database containing the existing data. Keep Preview and Production URLs separate.

For Blob, configure either `BLOB_READ_WRITE_TOKEN` or the project's Blob OIDC connection plus `BLOB_STORE_ID`. Set `BLOB_ACCESS=private` and `NEXT_PUBLIC_BLOB_ACCESS=private`. The store itself must support private access. Profile photos always use private access; choosing a public store does not make private photos safe. Private report scope also requires private storage because an existing public Blob URL bypasses application permissions.

For account recovery, configure `RESEND_API_KEY` and a verified sender in `MAIL_FROM`. Recovery responses hide whether an account exists; missing mail configuration is recorded as an operational error. Test recovery with a controlled account after configuring the sender.

Do not copy local-only `HYFE_DB_ADAPTER=local`, `HYFE_STORAGE_ADAPTER=local`, `HYFE_PGLITE_PATH`, local storage directories or demo seed credentials into Vercel. Production refuses silent local storage/database fallback. Demo credentials are only for explicit local test seeds.

## Shared database and cutover

Before deploying a schema migration against the old site's database, stop writes from the old `HYFE_website` application and take a Neon backup/branch. Its old snapshot writer deletes and recreates table rows and can erase newly added profile/email fields if both applications write to the same database. Setting identical connection strings alone does not make concurrent writes safe.

Validate the new project against the development branch first. At cutover, keep the old site read-only, apply the new build/migrations to the backed-up database, test login/approval/report downloads/profile photo consent, and then move the domain. Preserve the old deployment and database backup for rollback. Do not restore the old snapshot writer against the migrated live database.

Existing sessions may be invalidated by the new secret/cookie configuration. Existing accounts and password hashes remain; no production demo accounts are created. Legacy accounts without email/cohort stay private until the owner or an administrator supplies the required details.

Existing users can register their recovery email at `/account`. This separate account tool preserves the authored profile form's original element structure.

## Preserved tools

The source-designed pages use the original Front markup/styles. Existing tools remain available at `/lounge/boards`, `/lounge/teams/*`, `/lounge/notices`, `/lounge/market`, `/lounge/interviews/*`, `/admin/dashboard`, `/admin/users`, `/admin/posts`, `/admin/recruiting`, `/admin/banners`, and `/admin/audit-logs`. New tools include `/admin/profiles`, `/admin/schedule`, and `/lounge/case-study/new`. Old private `/member/teams`, `/member/notices`, `/member/market`, and `/member/interviews` links redirect to their Lounge equivalents; `/member` now shows the public consented profile list.

In /admin/profiles, enter 입회 기수 for the person's original cohort and 임원 활동 기수 for the term being shown (for example, entry 37 / executive term 39). Leaving the executive term blank preserves the entry-cohort fallback. Public profile consent remains separate from account approval.

For interview access, use /admin/users and choose '일반회원 · 면접 후기 열람·작성 허가' for the approved member. This grants both reading and writing through the existing INTERVIEW_REVIEWER tier. Switching back to 일반회원 revokes both immediately. Local demo account interview / interview1234 already has this grant; member / member1234 does not.

Implementation branch: feat/pr1-infrastructure. This task does not merge main. For Vercel Preview select this branch; for Production review and merge it into your chosen production branch, or explicitly configure that branch in Vercel yourself.
