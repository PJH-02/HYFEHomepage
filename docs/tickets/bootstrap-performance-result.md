# Navigation database performance acceptance

Scope: requested improvements 1–3 only; no navigation, original Front, layout, CSS, schema, package, region, workflow or production resource changes. Based on upstream Sunnyhan5651/HYFE_Homepage main 4adb746. Target branch perf/bootstrap-db in upstream, not the fork.

Worker: refactor / opencode/deepseek-v4.1-flash-free, run refactor.DYqsg8M6. Focused 42/42 tests and full 130/130 tests passed (recorded test exits 0). Worker timed out before final report at 1200 seconds: actual worker exit 124, launcher exit 1; not represented as successful worker completion. Lead inspected all partial files and logs, implementation was complete, no repair delegation/fallback required. Lead retained deleted_at IS NULL in the consolidated session SQL and added an empty-deletion-marker assertion as a small independent compatibility/security review correction. No wholesale takeover of failed implementation.

Native Git baseline was clean except the ticket. WSL raw Git recorded baseline/final diff-check 2 because of existing Windows line-ending representation; no unrelated whitespace repair. Native staged diff-check is the final acceptance reference.

Public cache: recruiting settings, history and audit-selected banner overrides only; versioned keys and tags, hashed DB target namespace, 60-second TTL. Recruiting and banner writes invalidate immediately after commit. No actor/session/report/profile/application/alumni data enters shared cache. Alumni consent is checked fresh on /alumni. History has no in-app write endpoint; direct database edits may take the TTL to appear; future writers must invalidate PUBLIC_HISTORY_TAG. Users and session versions use one SQL statement and React request-scoped memoization, never persistent caching.

Independent SQL/cache harness (controlled query and Next-cache substitutes, NOT production latency; session SQL excluded): warm About initial-data reads decreased VISITOR 4→0, MEMBER 5→0, ADMIN 6→0; warm Reports VISITOR 5→1, ADMIN 7→1. About cold data reads now 2 and start concurrently. Real Next runtime validation is recorded below separately.

Final independent acceptance: PASS for this ticket.

- Typecheck and authored-source verification: exit 0.
- Full independent run: 129/130 passed, existing private-report test exceeded its explicit 30s mounted-filesystem cold-import limit; full command exited 1. Isolated unchanged integration file rerun passed 22/22 (private-report case 22.8s), exit 0. No timeout/assertions changed. This is not presented as a single all-green independent full-suite run. Worker had separately passed 130/130 before the lead's strict deleted-marker compatibility check.
- Production build, CLI smoke and HTTP smoke: exit 0. Node22, isolated local PGlite and local storage; no production migrations or writes.
- Actual Next production runtime: 21/21 checks, exit 0, HTTP requests against a loopback server with local fixture accounts. A preload outside Git traced only SQL categories (no parameters/statements/credentials). Authenticated warm About executed exactly one session SELECT across layout/page/bootstrap; anonymous warm About executed zero SQL and did not contain the admin identity.
- Actual recruiting/banner writes expired their caches before the next page response; the next unchanged request used cached common data. Invalid writes returned 400 without eviction. Existing member cookie observed INTERVIEW_REVIEWER grant and MEMBER revocation in RSC responses, with interview API 200 then 403 respectively.
- Original Front, layout/components, frontend adapters, package files and workflows remain unchanged; final native diff-check is the whitespace reference.

Controlled SQL/cache results are in .integration-qa/bootstrap-query-baseline.json and bootstrap-query-after.json outside Git. Actual runtime results and build/test/smoke logs are also outside Git (.integration-qa/perf-*.log). No live latency improvement is claimed before merge/deployment. Public history's 60-second revalidation uses Next's normal stale-while-revalidate behavior for external SQL edits; in-app recruiting/banner mutations explicitly use immediate expiry.

Push target: upstream Sunnyhan5651/HYFE_Homepage branch perf/bootstrap-db. Production rollout remains through main merge and the already configured fork synchronization/deployment workflow. This task does not change cloud settings or perform that merge.
