# Integration features — debug completion result

Status: PASS (pending lead combined acceptance)

## Route / model
- Selected provider/model: `opencode/deepseek-v4.1-flash-free` (debug route, no paid route/account change).
- Scope: isolated `.integration-features` clone only. No edits to main `HYFE_Homepage`, `.integration-front`, or `.integration-admin`.

## Reproduction
Focused suite before fix:
- Command: `cd Back && HYFE_DB_ADAPTER=local HYFE_STORAGE_ADAPTER=local AUTH_SECRET=local-api-debug-secret npm exec vitest run tests/integration-features.test.ts`
- Result: 1 failed | 10 passed (11), exit code 1.
- Failure: `hides pending or revoked profiles and photos until approved, consented members`
  - Error: `could not determine data type of parameter $1`.

## Root cause
`Back/tests/integration-features.test.ts:137` ran
`UPDATE users SET deleted_at=$2 WHERE id='user-pending'` with a single value `[now]`.
PostgreSQL/PGlite numbers parameters from `$1`; referencing `$2` with no `$1` leaves `$1` untyped and aborts the query. This was a test defect, not an API/repository defect. The production code path (`getPhotoAccess`) was correct.

## Fix (smallest change)
- `Back/tests/integration-features.test.ts:137`: `deleted_at=$2` → `deleted_at=$1` (same value, same assertion). No assertions weakened, no implementation changed.

## Verification (real exit codes)
- Focused tests (after fix): `HYFE_DB_ADAPTER=local HYFE_STORAGE_ADAPTER=local AUTH_SECRET=local-api-debug-secret npm exec vitest run tests/integration-features.test.ts`
  - Result: 11 passed (11), exit code 0.
- Typecheck: `npm run typecheck` → exit code 2.
  - Only error: `src/components/boards/BoardList.tsx(6,7): error TS2741: Property 'CASE_STUDY' is missing in type ... Record<BoardType, string>`.
  - This is the known integration-only BoardList/CASE_STUDY error that the lead fixes in main. No other typecheck errors. BoardList intentionally not edited (out of scope).
- Whitespace check: `git -c core.autocrlf=true diff --check -- Back/src/app/api Back/src/lib/integration Back/src/lib/auth Back/src/lib/storage/profile-storage.ts Back/src/lib/db/migrations/0002_frontend_integration.sql Back/tests/integration-features.test.ts` → exit code 0 (only inherited CRLF warnings, no whitespace errors).

## Contract spot-checks (confirmed in code + tests)
- PRIVATE reports: detail/attachment-list/list/download all require approved member role (`hasRoleAtLeast`/approved gating); covered by test.
- Private Blob: private report creation returns 409 unless `blobAccess()==="private"` (`Back/src/app/api/reports/route.ts:51`); photos always stored with `access:"private"` for Blob and local `private` root.
- Photo replace/delete: transactional metadata+audit with new-key orphan cleanup on DB failure; covered by test.
- Reset tokens: single-use transactional consume, expiry, session_version revocation, old-token null / new signed-version accepted; covered by test.
- CASE_STUDY: title/category PATCH syncs linked `schedule_events`; generic `DELETE /api/posts/[id]` returns 400 and preserves schedule link; covered by test.
- Schedule recurrence: `WEEKLY_MON_THU` uses weekday 1 (Mon) and 4 (Thu), month bounded to `lastDay` (≤31), `scope` filter, and `endsAt` derived from event duration (not recurrence expiry); factual window Nov 1–Dec 17 2026 from seed setting.
- Bootstrap: safe profile IDs/owner IDs, `photoUrl` null when no photo, role-gated sections, report metadata/authorName/content, interview/case content+author, schedule `sourcePostId`/`recurrence`; no emails/keys/passwords in public bootstrap.

## Changed files
- `Back/tests/integration-features.test.ts` (one-line parameter-index fix).
- `docs/tickets/integration-features-result.md` (this file).

## Unresolved blockers
- None attributable to this ticket. The only remaining typecheck error is the known out-of-scope BoardList `CASE_STUDY` mapping that the lead resolves in main.
- Final combined acceptance (frontend integration, full build/HTTP/visual) remains with the lead.
