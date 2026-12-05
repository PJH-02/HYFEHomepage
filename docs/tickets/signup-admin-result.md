# Signup and admin implementation result

## Worker route

Used the user-authorized Codex-native fallback pinned to `gpt-6-luna`. The preferred OpenCode GLM implementation worker failed before editing because it could not connect to localhost:3001. No other writer ran concurrently.

## Changes

- Signup persistence now returns an application ID after commit; the API returns a pending application receipt. The browser accepts success only when `ok`, ID, login ID, and pending status match, and keeps the form available when confirmation is missing or malformed.
- Admin applications reload from the authorized users API on install, focus, visibility return, or manual refresh. The complete users query no longer truncates at 1,000, rejected rows are excluded from the pending count, and other admin pages use the admin-only count endpoint.
- Added searchable member and role management in `/admin`, with status, team, confirmation for admin grants/removals, an explicit apply button, and inline errors.
- Added migration `0004_multiple_admins.sql`; role changes serialize against concurrent changes, revalidate the acting admin, reject self-demotion and last-admin removal, validate stored roles, clear stale approval/rejection metadata as appropriate, and keep audit records.
- Kept `Front/design` sources unchanged. Generated runtime artifacts were updated only through `npm run sync:design`.

## Evidence and limits

The false-success condition is confirmed in the frontend: HTTP 200 HTML, empty/malformed success payloads, and `ok:false` must not disable the signup form. The live admin list was stale before this change. These findings do not establish the historical cause for sunnyhan5651's missing production record. The public availability probe found no active account for that ID in the checked deployment; it cannot establish whether an earlier request persisted elsewhere or why the user saw success.

## Validation

Run through the repository's configured WSL Node 22.22.0 environment:

- `npm run sync:design` — exit 0 (69 assets synced)
- `npm run typecheck` — exit 0
- `npx vitest run tests/signup-feedback.test.ts tests/signup-adapters.test.ts tests/frontend-mapper.test.ts tests/bootstrap-performance.test.ts tests/domain-policy.test.ts tests/g004-flows.test.ts` — exit 0, 6 files / 72 tests passed
- `git diff --check` — exit 0; only Git's existing LF-to-CRLF informational warnings were printed

The worker did not run the full suite, production migration, build, or browser acceptance. Independent lead results follow.

## Independent Codex review and verification

- Initial debug inspection `debug.kAyrJBy6` was stopped with143 for expanded scope; `debug.7Fv11iwA` exited0 without implementation. GLM run `implement.ACRaISnY` exited1 with an API connection error before source edits; its partial state and logs were checked before the authorized native fallback.
- Native Git baseline/final diff checks were0. WSL raw CRLF diagnostics already existed at baseline (2); unrelated line endings were not repaired.
- Actual local browser baseline proved successful signup persisted the entered identity as PENDING_USER, fresh admin reload found it, and pending login could not access Lounge/admin APIs. Open admin snapshots and the header count on other pages were stale. Mock HTML200 and JSON200 ok:false both produced false signup success before the fix.
- Independent whole suite passed142/142 (15 files, exit0). After small lead review corrections to admin scrolling/error recovery, typecheck and20 related tests passed. After rebasing to upstream/main `eef8e5c`, typecheck and21 signup tests passed. The latest main success-message layout and Front changes were preserved when resolving two signup conflicts.
- Earlier production builds, CLI smoke and HTTP smoke passed. Browser testing also exposed mandatory snapping obstructing controls in the long admin document; admin-only free scrolling and successful-refresh error clearing were added. Original Front sources and historical migration files remain unchanged relative to the latest upstream base.

The rebased build passed. Browser checks passed actual multi-QUANT signup, live pending list, false-success blocking, actor guards, role search/grant/revoke, correct greeting, and immediate permission revocation. They additionally found an existing reject-button/API mismatch: the button sent an empty POST while the reject handler parses a request body. Lead supplied the existing default reason as JSON; approval payload semantics remain unchanged. JavaScript syntax and native diff checks passed after this one-line correction.

Final production rebuild passed (exit0). Actual headless Chrome UI/API acceptance passed42/42 (exit0), including:

- Quant admin plus two newly registered Quant applicants, confirmed receipt and persisted role/identity; pending login/route/API guards and zero applicant-list fetches from anonymous/pending UI.
- Old pending rows behind1,001 newer approved fixtures, open-page refresh, UUID action targets, all three tabs, approve/reject/reapprove and accurate pending count on other pages.
- HTML200/ok:false/missing-receipt rejection without disabling input, duplicate-submit suppression, failed refresh retaining rows with inline error, and successful retry clearing that error.
- Member search, canceled grant sending no mutation, second-admin grant, real greeting, self-control protection, admin revocation observed by the existing session, invalid/missing-target/CSRF guards, and role persistence after reload.
- Intermediate admin scroll positions700→1200, desktop/mobile screenshots independently inspected, no horizontal document overflow at390px, no browser exceptions.

All fixture data, local credentials, screenshots and run logs remain outside Git. No production account, DB migration, approval, role mutation, Vercel configuration or deployment was performed. Only public production HTTP reads were used for diagnosis. Human PR merge/deployment remains the rollout step; Vercel's existing vercel-build applies migration0004.

Acceptance: **PASS** for the verified fixes and requested admin feature. Historical sunnyhan5651 response details remain unavailable, so its original triggering condition is not asserted as proven.
