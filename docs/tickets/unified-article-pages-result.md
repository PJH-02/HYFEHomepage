# Unified article pages worker result

## Worker and route

- Worker: Codex native child agent, pinned to `gpt-6-luna` under the user-authorized fallback.
- Provider/route: Codex native; the configured FreeLLMAPI implementation gateway preflight to `localhost:3001` returned connection refused (`curl 7`, HTTP 000). The authorized fallback was announced before implementation; lead model/authentication and accounts were unchanged.
- Repository scope: only paths listed in `docs/tickets/unified-article-pages.md`.

## Implementation summary

- Routed Case Study, Notices, all four team output details, report details, and existing Interview details through the authored article shell and shared attachment list.
- Kept MEMBER and expected-board checks ahead of private post reads; preserved author/admin edit controls, Case Study deletion, interview protection/watermark/audit, and report return-to filtering.
- Added detail route context mapping, editor/reserved-route exclusions, Notice hero/crumb labeling, and raw team-detail MEMBER enforcement in the root layout.
- Added correlated `EXISTS` PDF presence in report bootstrap and GET API rows, fail-closed mapping, conditional report/home PDF affordances, and a pattern-checked design pipeline seam.
- Reused canonical pages for legacy member notice/interview detail routes. No schema, dependency, policy, editor, or Front source changes were made.

## Focused checks

All commands ran in WSL with the repository's configured Node 22 path.

- `npm run sync:design` — exit 0.
- `npm run typecheck` — exit 0.
- `npx vitest run tests/article-navigation.test.ts tests/frontend-mapper.test.ts tests/design-preservation.test.ts tests/bootstrap-performance.test.ts` — exit 0; 4 files, 29 tests passed.
- `tests/design-preservation.test.ts` confirmed original source CSS and image bytes remained intact.

The first run of the focused tests caught an assertion-shape issue in the newly added route test (`toMatchObject` expected an explicit undefined property). The expectation was corrected, then the prescribed focused suite passed. No application test failures remain in this focused set.

## Acceptance status

Worker implementation and focused checks completed. Independent lead results follow.

## Independent review and acceptance

- Baseline headless Chrome reproduced legacy headers on Case Study, team and notice detail pages, and8 PDF icons on8 Report fixtures including no-attachment/image-only/deleted-PDF cases.
- Source review preserved raw private-route MEMBER checks, board-type filtering, owner/admin actions, interview protection/audit, safe Report return context and download ACLs. Original Front sources remain unchanged. PDF presence is read in the existing report SQL statements rather than per-row requests.
- Independent initial full suite139/139 passed. After PR12 merged, the branch was rebased onto upstream/main `f3d68cc`, preserving its signup/admin changes; the integrated whole suite143/143 passed (15 files, exit0).
- Lead corrected the legacy alias segment configuration to explicit local `dynamic` constants after Next's build rejected re-exported configuration. Notice document-title override is now passed through the runtime's existing title assignment so the final route initialization cannot revert it to Schedule. The final production build, CLI smoke and HTTP smoke passed (all exit0).
- Browser harness corrections: action checks were narrowed to the article navigation to exclude the global profile-edit link; the Case Study list selector was corrected from nonexistent csBody to the original csList. These did not require application changes. The local deleted fixture was restored between runs, with the server closed before reopening its PGlite store.

Final actual headless Chrome UI/API run passed82/82 (exit0), with no client exceptions:

- All9 BoardTypes show the authored hero/article shell without legacy SiteChrome/styles; notices preserve scoped title/crumb/document labels and legacy member aliases redirect to the canonical authored details.
- Presenter/event metadata, owner/admin actions, unauthorized-action hiding, interview watermark/copy protection, private/missing/wrong-board notices, and authenticated download rules remain functional.
-8 Report fixture combinations cover public/private PDF presence, no attachment, image-only and deleted PDF. Initial/live API rows and list icons agree; home cards omit unavailable PDFs. Actual authorized PDF downloads succeed and unavailable/private anonymous requests return404.
- Report detail/list query return context, long article scrolling at an intermediate position800, mobile viewport, Case Study deletion/full-document list return and missing deleted post all passed. Desktop/mobile screenshots were independently inspected.

Native final diff-check:0. Original Front files and historical migrations remain unchanged relative to the integrated upstream base. All fixture DB/storage, local credentials, screenshots and run artifacts live outside Git. No production DB/Blob/account/configuration/deployment changes were performed.

Acceptance: **PASS**. Human PR merge and the existing deployment pipeline remain the rollout step.
