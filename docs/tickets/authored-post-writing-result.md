# Authored writing and board interaction acceptance

Base: upstream/main `1ae7f03`; branch `fix/authored-post-writing`.

## Implementation and ownership

Worker: OpenCode debug/build agent, `opencode/deepseek-v4.1-flash-free`.
Initial run `debug.sUqYGfBE` was intentionally stopped with 143 when the user expanded scope; no implementation changes existed at that checkpoint.
Implementation run `debug.ZLl0Hxdp` finished its scoped code and focused checks but reached the 1800-second limit before a final report (worker 124, launcher 1). Logs, source, actual exits and partial diff were inspected; no writer remained before lead edits. No model/provider substitution or repair delegation was used.

Worker checks: typecheck 0; authored writing/navigation 15/15; preservation/sync/bootstrap/mapper 25/25. Codex independently reviewed the diff and corrected a small mapper case-normalization issue so legacy lowercase AP/MM/FE records match the visible filter labels, with regression cases. This was a bounded review correction, not a replacement implementation.

Native Git diff-check baseline and final: 0. WSL raw CRLF diagnostics were already present at baseline (2); unrelated line endings were not rewritten. Generated design artifacts are ignored and rebuilt through sync:design, not manually edited or committed.

## Behavior

- Existing role policies retained: admin public reports; reviewer/admin interviews; approved members Case Study and team materials.
- Report and interview new/edit pages reuse the authored header, hero, footer, typography and tokens. Existing form fields, attachments, metadata and RECRUIT_MATERIAL editing remain supported.
- Successful interview create/edit returns to its board only after confirmed save. Failures retain form input; attachment retries reuse the saved ID; duplicate pending submissions remain blocked.
- Mandatory page snapping is disabled only for authored detail/editor documents. Original home/list snapping and interview copy protection/watermark remain.
- Original Front source changes only the existing report SUBK configuration line: Derivatives 전체/매크로/상품 and Quant 전체/AP/MM/FE. Existing IBD and Research labels remain. API filters, totals, aliases, search, visibility, pagination and editor classifications are connected.
- Historical unclassified records remain under 전체; no classifications were invented or data migrated.

## Independent verification

Local-only fixture DB and storage live outside the repository. No Vercel, production DB, Blob, account or cloud writes were performed. Headless Chrome uses an isolated browser context and the original pinned animation scripts; no CUA or user browser profile is used.

Baseline reproduced missing Report/Case Study CTAs, legacy interview editor, missing Derivatives segments and desktop wheel scrolling snapping back to 0 twice on a long interview.

Initial full suite: 137/138 passed; the added lowercase regression exposed a cached old mapper transform while the review correction was being applied. Fresh focused run after the correction: 20/20, typecheck 0, exact design preservation verification 0. Remaining acceptance results are recorded below after completion.

Final full suite: 15 files, 138/138 passed (exit 0). `npm run build`, `npm run smoke` and `npm run smoke:http` passed (all exit 0).

Browser harness corrections: the first run lost a POST response body after the intended full-document redirect; response capture was moved before fulfillment. A second harness wait selected a hidden original form status instead of the active editor and was narrowed to the editor. Neither required an application change. Test-created local posts were cleaned up through the existing API.

Headless actual UI/API acceptance: 42/42 passed, exit 0, no page exceptions or dialogs. Admin/member/reviewer actions, denied member API 403, exact segments for all four teams, anonymous private-record exclusion, aliases and legacy AP rendering, displayed-label search, page-2 detail/back context, new/edit forms and real saves, 403/non-JSON/missing-ID retention, pending double-submit, attachment failure/retry without duplicate post, saved classification, and desktop/mobile overflow all passed. Screenshots at 1440x900 and 390x844 were independently inspected.

Long interview scroll: snap `none`, wheel positions 750 -> stable 750 -> 1250 -> 950; copy protection preserved. Home and list still report `y mandatory`.

Acceptance: **PASS**. Local browser artifacts, fixture data and credentials are outside Git; test-created posts were removed through the local API. Human PR merge and existing deployment pipeline remain the rollout step.
