# Article navigation repair 1 — completion result

Status: PASS for ticket-scoped checks (lead owns combined acceptance)

## Route / model
- Selected provider/model: `opencode/deepseek-v4.1-flash-free` (debug lane, no paid route/account change).
- Scope: isolated `.integration-features` clone only. No commits/pushes, no browser runs, no backend policy edits.

## Reproduction
- `cd Back && npm run typecheck` before fix: exit code 2.
  - `src/app/lounge/interviews/[id]/page.tsx(22,554): error TS1381 ...`
  - `src/app/lounge/interviews/[id]/page.tsx(22,557): error TS1003 ...`
- Root cause: partial interview detail JSX left `InterviewProtected` unclosed / replaced its closing tag with a fragment, so the whole detail page could not parse. The sync script also had a malformed `replaceOnce` call (extra argument) that generated the wrong router seam, plus report rows lacked `returnTo`.

## Fix (smallest changes)
- `Back/src/app/lounge/interviews/[id]/page.tsx`: closed `InterviewProtected`, gate with `requireRole("INTERVIEW_REVIEWER")`, fetch/audit only after gate, remove `/ local-demo` watermark, edit only for author/ADMIN, authored not-found shell.
- `Back/src/components/frontend/FrontendPage.tsx`: signed-in MEMBER below reviewer gets `bootstrap.accessDenied` + authored notice instead of login redirect; anonymous/pending still redirect; authorized interviewer gets `후기 작성` plain anchor appended to original `iv-note`; list section hidden/inert with original IDs preserved on detail.
- `Back/src/app/reports/[id]/page.tsx`: authored not-found shell, encoded attachment IDs, private/attachment guards kept, safe `returnTo` via shared helper.
- `Back/src/lib/navigation/frontend-paths.ts`: new `safeReportReturnTo` (exact `/reports` pathname only, same-origin, rejects `//`/backslashes/external/malformed, whitelists bounded q/team/subKind/category/page; default `/reports`).
- `Back/src/app/layout.tsx`: root body/authored classes use normalized detail path; reserved/new/edit still excluded.
- `Back/src/lib/integration/frontend-mapper.ts`: `routePath` optional.
- `Back/src/lib/frontend/adapters.js`: report rows get encoded `returnTo` immediately after live report `history.replaceState`.
- `Back/scripts/sync-design.ts`: fixed router seam to `window.__HYFE_BOOTSTRAP?.routePath`; keep interview shell visible when `accessDenied`.
- `Back/src/components/frontend/AuthoredArticle.module.css`: token-based scoped watermark/copy protection.
- `Back/tests/article-navigation.test.ts`: add pure route/returnTo coverage.
- Regenerated artifacts via `npm run sync:design` only.

## Verification (actual exit codes)
- `npm run sync:design` → exit 0 (`Synced 69 source assets`).
- `npm run verify:design` → exit 0 (`Verified exact authored source preservation.`).
- `npm run typecheck` → exit 0.
- `npm test -- tests/article-navigation.test.ts` → exit 0, 1 file / 7 tests passed.
- Additional related regression: `npm test -- tests/article-navigation.test.ts tests/frontend-mapper.test.ts tests/design-preservation.test.ts` → exit 0, 3 files / 15 tests passed.

## Blockers
- None in ticket scope. Full unit/API/security suite and real browser list-detail-list remain lead acceptance; no production/live calls made.
