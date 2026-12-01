# Bounded editor integration refactor

Use `opencode/deepseek-v4.1-flash-free` refactor route. Work ONLY this isolated `.integration-admin` repo. Preserve existing uncommitted admin/CaseStudy work; don't edit it. No recursive workers, cloud/browser/accounts/secrets/network API calls, commit/push/deploy. Lead owns requirements/review/independent checks.

## Allowed paths
Back/src/components/boards/PostEditor.tsx, Back/src/app/lounge/interviews/new/page.tsx, Back/src/app/lounge/interviews/[id]/edit/page.tsx, docs/tickets/interview-editor-result.md ONLY. Three current files were copied from lead main. Other API source can be READ in sibling main `HYFE_Homepage/Back/src/app/api/lounge/interviews` and `api/posts/[id]`; never edit main. No Front/layout/CSS/package changes.

## Objective
Retain existing legacy editor behavior and optional reportMetadata fields already added. Add optional interviewMetadata {subject,department,employmentType,cohort} controls to existing PostEditor, using its current form styles. Use team-independent company name, department, type intern/full, integer cohort0..99 or null. Labels in Korean. Existing default category/companyType controls stay. Do not change any original Front template.

Canonical interview new/edit pages must use /api/lounge/interviews and /api/lounge/interviews/[id] (old /api/member endpoint discards new fields). Admin/reviewer role guards and owner/admin edit guards remain. For editing, query safe extra metadata directly via existing query helper; getEditablePost still returns legacy fields. Set interviewMetadata initial values. POST/PATCH API body fields subject,department,employmentType,cohort accepted. API returns {ok,id} for create and {ok:true} for edit. Generic report/team endpoints still return {ok,post}.

PostEditor upload must support saved id from data.post.id, data.id or edit endpoint id. Preserve actual existing uploadPostAttachments helper for private files. Prevent duplicate writes on rapid submits with pending flag/ref; catch network/non-JSON/non-2xx errors and show truthful existing formMessage. When a NEW post saves but attachment upload fails, remember created ID before upload. Retrying must PATCH that record (report/team via /api/posts/id, interview via /api/lounge/interviews/id), never create a duplicate. Report partial failure honestly with saved detail link if practical. Keep selected file state/form controls unchanged on errors. Successful save actual API result only. No fake records.

## Verify
No node_modules currently in this clone; do not install a second dependency tree. Lead main is refreshing dependencies. Use node/typecheck only if available; record missing prerequisite truthfully. Run `git -c core.autocrlf=true diff --check` scoped to these files. Read original component first and produce small readable change. Record model, changed files, exact commands/exits and remaining blockers in result doc. Hand source back promptly; lead will copy only allowed paths and run combined build/HTTP tests. Do not claim independent PASS from source inspection.
