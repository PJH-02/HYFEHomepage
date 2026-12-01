# Admin and Case Study UI worker result

## Route and scope

- Selected implementation route: Codex-native child fallback pinned to `gpt-6-luna`, authorized by the user after the GLM gateway returned HTTP 000.
- Wrote only within the ticket's allowed admin profile/schedule page and component paths, Case Study new/detail/edit pages and editor component, plus this result record.
- No recursive delegation, package change, commit, push, deployment, cloud account, secret, or live request.
- Temporarily linked `Back/node_modules` read-only to the main checkout for typecheck; removed the link after checking.

## Implemented

- `/admin/profiles`: ADMIN-gated safe server query and an interactive manager for account-less create, edit, soft-delete, public-consent grant/revocation, team/cohort/executive/role/order, career rows, and profile photo upload/replace/remove requests. Mutations use JSON/FormData endpoints, pending states, server error messages and reload returned data.
- `/admin/schedule`: ADMIN-gated initial event query and CRUD manager for manual events. Datetime-local values are converted from KST to ISO, dates display in KST, and source-post events link to their Case Study and stay read-only.
- `/lounge/case-study/new`, `/[id]`, `/[id]/edit`: member-gated create/read flows, server-side author/admin edit authorization, detail metadata and attachment links, and author/admin delete controls. The editor enforces four fixed presenter teams, handles save/attachment upload separately, reports partial upload failures, and redirects only after success.
- No index/list route, layout, proxy, API, database, or Front files were changed.

## Checks

| Command | Exit | Result |
| --- | ---: | --- |
| `HYFE_DB_ADAPTER=local HYFE_STORAGE_ADAPTER=local AUTH_SECRET=local-admin-ui-test npm run typecheck` from `Back/` | 0 | Passed after fixing nullable department and role-title draft handling. |
| `git diff --check` from clone root | 0 | Passed. New implementation files are untracked and were not included in Git's tracked diff check. |

## Integration notes and status

- The current read-only sibling API source has profile-photo `POST` but no `DELETE /api/admin/profiles/[id]/photo` handler. The UI sends the ticket-required DELETE and reports the server's non-2xx response instead of claiming success; API owner should add the handler.
- Profile and schedule APIs depend on integration schema not present in this isolated base checkout. No HTTP/runtime tests were run, as the ticket assigns independent runtime acceptance to the lead.
- A supplied `docs/tickets/admin-feature-ui.md` exists as untracked input in this clone and was preserved.

**PENDING lead acceptance.** Typecheck passes; runtime and integration checks remain outstanding.
