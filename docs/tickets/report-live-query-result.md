# Bounded report query integration result

## Worker, provider, model

- Route/provider: OpenCode refactor lane.
- Model: `opencode/deepseek-v4.1-flash-free`.
- Clone: isolated `.integration-front`. No commit, push, merge, reset --hard, deploy, Blob/DB/mail, browser, proxy, or recursive delegation was run.

## Scope

Touched only the ticket-allowed files:

- `Back/src/lib/frontend/adapters.js`
- `Back/src/lib/integration/frontend-mapper.ts`
- `Back/src/app/api/reports/route.ts`
- `docs/tickets/report-live-query-result.md`

Source generator, generated runtime/markup, profile/auth/board/calendar/banner adapters, and all other prior uncommitted frontend work were left intact. No generated files were edited; the lead must regenerate them.

## Implementation

1. Mapper (`frontend-mapper.ts`)
   - Extracted the existing report-row adaptation into exported `mapReportRow(row): FrontendReport`, preserving team (`team()` + `BOARD_TEAMS` fallback + `Research`), kind (`subKind || category` through `KIND_NAMES`), cohort, term/date formatting, opaque `id`/`no`, `co` (subject fallback companyType), and public/member scope.
   - `mapFrontendBootstrap` now uses `reports: data.reports.map(mapReportRow)`; no other mapper behavior changed.

2. API GET (`reports/route.ts`)
   - Kept approved-member visibility policy: approved `MEMBER+` sees all teams/all visibilities; visitor/pending is restricted to `visibility='PUBLIC'`. Legacy `category='notice'` rows remain excluded.
   - Team filter and q team matching both use the shared `COALESCE(team, CASE board_type ... ELSE 'RESEARCH' END)` expression, matching the SELECT projection.
   - Authored display team is passed through the existing `normalizeTeam`; invalid/empty results are ignored rather than adding a filter.
   - `subKind` is normalized through the existing `normalizeReportSubKind` before the `sub_kind` predicate.
   - q is escaped for `\`, `%`, `_` and matched with `ILIKE ... ESCAPE '\'` on title, subject, and canonical team, preserving literal source search semantics; length is still capped at 120.
   - `page`/`pageSize` use a finite, floored, bounded helper (page 1..10000, pageSize 1..50) with sane defaults when absent/blank/non-finite.
   - Response keeps `{ok,posts,total,page,pageSize,totalPages}` and adds `records: posts.map(mapReportRow)`. POST metadata/audit/private-Blob guards were not modified.

3. Client (`adapters.js`)
   - Added `installLiveReportSearch()` and included it in the existing `installLiveAdapters` and `window.__HYFE_DATA_READY` `Promise.all`, so the first load is awaitable.
   - Runs only when `location.pathname === '/reports'`; reads active `rptTabs[data-team]`, `rptSeg[data-kind]`, and `rptQ`, plus existing `rptBody`/`rptEmpty`.
   - 200 ms debounce on q input, immediate fetch on team/kind tab changes, stale requests aborted via `AbortController` + version guard.
   - Replaces `RPT` in place with server `records`, then calls the authored `renderRpt()` so the original row renderers and active source filters are preserved; no new DOM, wrappers, pagination controls, or CSS.
   - Restores the authored empty-state markup after errors on subsequent success, and surfaces real errors in `rptEmpty`.
   - Uses `IntersectionObserver` on the last existing row to append the next page until `total`/`totalPages` is reached.
   - No protected/profile fetches were added; only `/api/reports` is called.

## Commands and real results

- `node --check Back/src/lib/frontend/adapters.js` → exit 0.
- Concatenated current generated runtime + updated adapters, then `node --check /tmp/opencode/runtime-concat.js` → exit 0 (validates the injected-script concatenation syntax).
- `cd Back && npm test` → exit 0; 4 files, 42 tests passed.
- `git add -N` on the two untracked allowed files, then `git -c core.autocrlf=true diff --check -- <allowed files>` → exit 0; only expected `LF will be replaced by CRLF` warnings. Index restored with `git reset` afterward.
- `cd Back && npm run typecheck` → exit 1, blocked only by modules absent from this clone:
  - `src/app/api/reports/route.ts(7,55): TS2307 Cannot find module '@/lib/integration/repository'`
  - `src/lib/integration/frontend-mapper.ts(2,43): TS2307 Cannot find module '@/lib/integration/bootstrap'`
  - `frontend-mapper.ts(120/127/135/139/141): TS7006 implicit any` for `row`/`item`, a consequence of the unresolved `IntegrationBootstrap` type making `data` untyped.
  - These are clone omissions called out by the ticket; no out-of-scope module was created or edited.

## Migration risks / handoff notes

- The browser only receives these changes after the lead regenerates `runtime-source.ts`/`runtime.js` from `adapters.js` (e.g. `npm run sync:design`); generated files were intentionally not touched.
- Typecheck is expected to pass in the full repository once `@/lib/integration/repository` and `@/lib/integration/bootstrap` exist. The implicit-any errors should disappear with the real `IntegrationBootstrap` type.
- Server `subKind` correctness depends on the lead's `normalizeReportSubKind` canonical values matching stored `sub_kind`; the client sends authored `산업`/`기업`/`IPO`/`M&A`. Report `kind` display mapping was intentionally left unchanged per the ticket, so any new sub-kind canonicalization must align with `KIND_NAMES`.
- The authored `renderRpt()` still re-filters the server page client-side (team/kind/q). q field semantics differ slightly between SQL (title/subject/canonical English team) and the authored client filter (co/title/Korean team label/kind), so displayed rows remain governed by the authored renderer.
- Initial bootstrap reports (up to 100) are replaced by server page 1 (pageSize 50) on load; tab counts reflect loaded records rather than full team totals. Older records arrive through the intersection observer.
- The authored static `.rpt-pages` pagination markup is left untouched and is not updated by this client work, per the no-new-controls constraint.
- Final typecheck, build, HTTP, and visual acceptance remain lead-owned.
