# Existing UI/content/profile corrections — lead acceptance

Local acceptance: PASS (2026-12-07, Asia/Seoul). Base upstream/main17581b8; branch fix/ui-content-profile. Implementation, review and verification are complete. Publishing the PR does not authorize merging or production account/deployment actions.

## Delivered scope

- Completed the2007 History sentence, preserved other history, enabled wrapping, and reserved Curriculum output-caption space.
- Removed the visible home institution dock and its reserved height; changed 가치투자팀 to 기업금융팀. Removed the requested Overview note and Curriculum suffix.
- Updated2026 HASFCA/HIFFY facts in the source and an idempotent history migration, retaining unrelated rows.
- Kept Case Study unclassified in list/detail/editor and ignored legacy category filters. Removed list summaries while preserving body search through an authorized boolean match, detailed content, presenters, schedule linkage and attachments. Initial bootstrap also omits unused Case Study content.
- Separated department and optional entry year in self/admin profile storage, editing and member cards; applied shared server validation, inline feedback and omitted/null semantics. Narrow legacy backfill preserves uncertain text. Adjusted preview/team label, career-add styling and photo-control padding.
- Removed the donut center100% and placed sector/ratio labels around corresponding slices. Added Alumni number-to-facts spacing.
- Deferred all user items under[기능 추가] to docs/backlog/deferred-ui-content-profile.md. No role, onboarding, notice-tab, administrator-account or permission workflow changes were made.

## Worker routes and baseline

The default freellmapi/glm-4.5-flash gateway was unavailable(curl7/HTTP000). Exact catalogs were checked. Direct opencode/deepseek-v4.1-flash-free debug execution was terminated after repeated reads without implementation; worker exit143, launcher exit1. Its private run is debug.1W7DtWUI under the normal codex-opencode run directory. WSL baseline/after diff-check both exited2 because the Windows checkout already used CRLF; no source changes were left. Native Git baseline diff-check exited0 and source diff was empty.

The explicitly authorized fallback used two gpt-6-luna workers in isolated worktrees with separate Front/Back ownership. Their own results are recorded separately. Codex lead independently reviewed source, diff, actual exits and browser results. No unrelated line-ending repair or dependency change was made.

## Lead corrections

- Removed the redundant CSS transform-origin from the SVG ring after real screenshots showed it below the chart; the SVG rotation already supplied its center. Rebuilt after correcting it, then verified the ring center at every viewport.
- Kept raw department strings unchanged when no separated year exists and verified escaping exactly once for R&D text.
- Removed unused Case Study body/category fields from the initial bootstrap query and localized the administrator field-validation error.

## Independent verification

- sync:design and verify:design: exit0; required DOM contracts, source/generated parity, unchanged image/token/component assets and generated JavaScript syntax passed. The final build repeated these checks after the SVG correction.
- typecheck: exit0; final production build also completed its TypeScript check.
- npm test: exit0;16 files,149 tests passed. Includes real migration/backfill/idempotence and preservation, self/admin API writes, invalid input rejection, nullable/omitted years and Case Study search/creation. The final subsequent source change only removed the redundant SVG CSS origin and was covered by build/design verification and browser inspection.
- npm run build: final exit0. An earlier build was deliberately stopped after the visual defect was identified; its failure is not a successful acceptance run.
- Headless Chrome against the final production build: exit0,75 checks passed, no page exceptions. Checked1280x720,1440x900,1920x1080 and390x844; actual chart positions/non-overlap, full History text, caption reachability, copy/dock changes, profile reload and inline feedback, direct invalid requests/no writes, administrator field persistence, exact-once escaping/raw legacy display, Case Study body search/category independence, create/update, real multipart PDF upload, attachment display and private access guard. All mutations used isolated local fixtures, not production accounts or services.
- Native git diff --check: exit0; only existing line-ending conversion advisories, no introduced diagnostics.

Private browser/build/test logs and screenshots are under the workspace's .integration-qa directory. Desktop/mobile chart and profile screenshots were inspected. Harness-only retries corrected stale local fixture history-cache state, a desktop-versus-mobile layout assumption and Secure-cookie handling in direct HTTP test requests; these did not require application changes.

## Rollout

Vercel's existing vercel-build runs the two additive SQL migrations on deployment after human merge. No manual Vercel/Neon/Blob settings or production account operations were performed. The existing60-second public-history cache policy remains. GitHub CI is checked on the published PR separately.
