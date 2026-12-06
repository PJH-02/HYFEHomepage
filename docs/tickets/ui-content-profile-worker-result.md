# UI/content/profile maintenance worker result

## Worker route

- Selected route: user-authorized Codex-native fallback, pinned to `gpt-6-luna`.
- OpenCode/FreeLLMAPI gateway was unavailable; the prior direct OpenCode worker exited 143 after repeated reads and left no source changes.
- No commit, push, merge, deploy, live account, or dependency action was performed.

## Implemented in this worktree

- Added `student_year` with an idempotent migration and a range constraint. The migration splits supported Korean legacy suffixes while preserving unrelated or future-dated text.
- Added shared department/year validation, self-profile reads and writes, admin profile list/detail/create/update support, editor fields, preview/card data, and Korean-year bounded selectors.
- Made omitted year values preserve existing data and explicit `null` clear it in self/admin PATCH paths.
- Removed Case Study category editing and detail classification; omitted categories use the opaque compatibility value `case-study`. Case Study list queries omit body/snippet data and expose only a body-match boolean for search results; category query parameters do not filter the board.
- Added a narrow history migration for the three requested 2026 awards and the exact known incomplete 2007 history string. Existing unrelated history rows remain untouched.
- Recorded the deferred requests in `docs/backlog/deferred-ui-content-profile.md`.

## Checks run

- `npm run typecheck`: exit 0.
- `npm test -- --run tests/persistence.test.ts tests/integration-features.test.ts tests/profile-fields.test.ts`: exit 0; 3 files, 40 tests passed. Covers migration backfill/idempotence and preservation, self/admin read-write behavior including omitted/null/invalid values, and Case Study category-free creation/body search without snippets.
- Earlier full `npm test`: exit 1, 15 files and 145 tests passed; one `design-preservation.test.ts` assertion failed because the authored Front source had changed before the generated output was synchronized. It was run before the final Front worker copy and is not final acceptance evidence.
- `npm run sync:design`, `npm run verify:design`, full post-integration tests, build, and browser QA remain with the lead agent.

## Acceptance state

Implementation is handed back for independent lead review. Do not treat this document as final PASS; generated output synchronization and visual/runtime acceptance are still pending.
