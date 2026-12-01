# Interview editor refactor worker result

## Route and scope

- Model/route: `opencode/deepseek-v4.1-flash-free` (refactor route).
- Worked only in this isolated `.integration-admin` clone; read the sibling `HYFE_Homepage` API source without editing it.
- Changed only the ticket-allowed paths plus this result record. Preserved pre-existing uncommitted `reportMetadata` work in `PostEditor.tsx` and did not touch admin/Case Study files.
- No recursive workers, cloud/browser/accounts/secrets/network API calls, commit, push, or deploy.

## Changed files

- `Back/src/components/boards/PostEditor.tsx`
  - Added optional `interviewMetadata` controls (Korean labels): 기업명, 부서, 전형 유형 (인턴/정규직), 기수 (`number`, `0..99`). Existing category/companyType/visibility/attachment controls and `reportMetadata` block unchanged.
  - Sends `subject`, `department`, `employmentType`, `cohort` when `interviewMetadata` is provided.
  - Resolves the saved post id from `data.post.id`, `data.id`, or the edit endpoint id.
  - Uses a pending ref/state to block duplicate rapid submits.
  - Parses responses defensively: non-2xx, `ok:false`, network errors, and non-JSON bodies produce a truthful `formMessage`.
  - Remembers a newly created id before attachment upload; retry PATCHes that record (`/api/lounge/interviews/<id>` for lounge interviews, `/api/posts/<id>` for report/team/legacy), so no duplicate is created.
  - Partial attachment failure keeps form/file state and, when practical, shows a saved-post link.
  - Kept the real `uploadPostAttachments` helper for private files.
- `Back/src/app/lounge/interviews/new/page.tsx`
  - Endpoint changed to `/api/lounge/interviews`; enabled `interviewMetadata={{}}`. Role guard and default category/companyType controls preserved.
- `Back/src/app/lounge/interviews/[id]/edit/page.tsx`
  - Endpoint changed to `/api/lounge/interviews/${id}`.
  - Reads safe extra metadata (`subject`, `department`, `employment_type`, `cohort`) with the existing `query` helper, scoped by `id`/`board_type`/`deleted_at`, and passes `interviewMetadata` initial values. `getEditablePost` still supplies legacy fields; role/owner guards unchanged.
- `docs/tickets/interview-editor-result.md` (this file).

## Commands and exits

| Command | Exit | Result |
| --- | ---: | --- |
| Syntax parse of all three files via sibling `typescript` `transpileModule` | 0 | All three parsed with no syntax diagnostics. |
| Temporary read-only `node_modules` symlink to sibling main; `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` from `Back/` | 0 | Typecheck passed; symlink removed afterward (no second dependency tree installed). |
| Same temporary symlink; `./node_modules/.bin/vitest run` from `Back/` | 0 | 5 files / 55 tests passed; symlink removed. |
| `git -c core.autocrlf=true diff --check -- Back/src/components/boards/PostEditor.tsx` | 0 | No whitespace errors (only the expected LF→CRLF autocrlf warning). |
| `git -c core.autocrlf=true -c core.whitespace=cr-at-eol diff --no-index --check /dev/null <each interview page>` | 1 | Expected non-zero for new-file comparison; no whitespace warnings emitted. Pages are untracked so the tracked diff check does not cover them. |
| `diff -u` of each page against the sibling main copy | n/a | Only the intended endpoint/`interviewMetadata` changes appear. |

## Remaining blockers / integration notes

- `/api/lounge/interviews` and `/api/lounge/interviews/[id]` do not exist in this isolated clone. They exist in the sibling main and were read only; the new/edit pages now target them. Runtime depends on the lead merging those routes plus the posts schema columns (`subject`, `department`, `employment_type`, `cohort`) from main migration `0002_frontend_integration.sql`.
- The edit page's extra-metadata query depends on those same columns existing in the lead database.
- The lounge interview partial-failure link targets `/lounge/interviews/<id>`, which exists in main but not this clone; it is only an `href` string, so it does not affect compilation.
- No HTTP/build acceptance was run here. I do not claim an independent PASS from source inspection; the lead owns the combined build and HTTP acceptance.

**Source handed back for lead acceptance.**
