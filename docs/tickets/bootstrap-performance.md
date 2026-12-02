# Reduce navigation database work (upstream repository)

Objective: implement requested performance items 1–3 only: route-specific/parallel bootstrap reads, request-scoped session deduplication with one SQL lookup, and public common-data caching with write invalidation. Baseline upstream main 4adb746, clean native Git checkout; branch perf/bootstrap-db. Target push is upstream Sunnyhan5651/HYFE_Homepage, NOT origin. Worker must not push, merge, deploy or access production.

Worker route: refactor, opencode/deepseek-v4.1-flash-free. Only one writer; lead reads/reviews during run. Avoid repeated full-suite runs after success; complete implementation and concise result promptly.

Allowed paths:
- Back/src/lib/auth/session.ts
- Back/src/lib/integration/bootstrap.ts
- Back/src/lib/frontend/bootstrap.ts
- new Back/src/lib/integration/public-content.ts (or similarly named public cache module)
- Back/src/app/api/admin/settings/route.ts
- Back/src/app/api/admin/banners/[id]/route.ts (prefer invalidation here after successful repository update)
- focused Back/tests/*performance*.test.ts and existing tests only for necessary contract assertions
- docs/tickets/bootstrap-performance-result.md

Invariants: original Front, authored HTML/CSS/JS layout, navigation and full-document reload behavior untouched. No dependencies/schema/region/env changes, no new third-party service, no paid route. Keep all role/revocation checks and private/profile/photo consent behavior. No production requests requiring an account, no secret reads. No broad reformat of unrelated files.

Implementation decisions:
1. getSessionUser is called by layout/page/bootstrap. Use React cache for RSC request-only memoization, NEVER module/global/persistent caching of users/cookies/roles. Single parameterized SELECT must return minimal safe fields including session_version and cohort/team so bootstrap does not re-query account metadata. Preserve deleted-user/session_version rejection and existing SessionUser callers; never return password hashes or version tokens to browser. Next request must observe role revocation/password reset immediately. React cache is intentionally a no-op outside an RSC render (API/test contexts); do not fake a global token map to satisfy tests.
2. Bootstrap: only query history on /history, public consented alumni on /alumni; applications list only for ADMIN on /admin. Keep existing member/report/interview/profile restrictions and all DTO fields (unneeded lists empty). Check actual authored consumers before reducing case/schedule reads; /lounge/schedule needs linked case presenters, /lounge/interviews should not fetch case/schedule data. Existing /api/auth/me already supplies admin pendingApprovalCount; do not break header counts or load full applicant rows for that badge. Parallelize independent permitted reads with Promise.all; do not merely wrap already awaited work.
3. Shared cache only actor-independent public recruiting settings, history and banner override data, short bounded TTL (e.g. 60s) and explicit versioned tags/keys using Next unstable_cache. Do not cache alumni consent data, profiles, sessions, applications, reports or private datasets. Public recruiting settings are common across all authored pages. Public banners must preserve original audit-based selection rule.
4. Public cache loaders must not call cookies/headers/session APIs. Use a test-safe path outside Next runtime where appropriate; no process-global Map for production cache. Make cache namespace safe between adapters/DB targets if persistent keys could overlap. Do not include plaintext connection strings in keys/logs.
5. After successful admin settings write and successful banner mutation, invalidate their tags immediately with supported Next16 revalidateTag(tag,{expire:0}) before response, without invalidating on failed writes. Tests outside Next runtime must remain usable; avoid swallowing production cache errors silently. History currently has no admin mutation API: TTL is fallback for external data edits; document that adding a future writer requires invalidation. Do not invent admin history CRUD now.

Acceptance:
- Tests quantify which SQL categories execute on /about,/reports,/history,/alumni,/lounge/interviews,/lounge/schedule,/admin for visitor, MEMBER, INTERVIEW_REVIEWER, ADMIN. Prove admin /about has no full applicant/history/alumni query; /admin retains authorized applications; all other auth gates preserved.
- Test independent query concurrency (deferred promises, not wall-clock sleeps).
- Test single session lookup fields, missing/deleted/revoked/version-mismatch cases, different users/requests isolation. Existing real permission lifecycle tests must remain green.
- Test public cache reuse and invalidation using a minimal controlled next/cache harness or actual Next runtime; clearly distinguish mocked behavior from real framework evidence. No giant fake-DOM harness.
- No changes to original Front or layout/navigation files.

Commands (Node22 WSL PATH includes ~/.local/bin and ~/.nvm/versions/node/v22.22.0/bin): cd Back && npm run typecheck && npx vitest run tests/*performance*.test.ts tests/integration-features.test.ts tests/security.test.ts. Then npm test once if needed. Lead independently executes acceptance and build. Record real command exit codes (set -o pipefail if piping). Existing mounted-Windows cold imports can time out the private-report test at 30s; record actual failure and isolated rerun, never alter unrelated timeouts/assertions. Native Git CRLF baseline is clean; WSL raw Git may report broad baseline whitespace—do not repair unrelated whitespace.

Deliver concise result with changed paths, cache/role boundaries, measured query counts and commands/exits. Do not repeat all checks after a successful run just to record another run. Stop after bounded implementation/tests; lead handles final review/push.
