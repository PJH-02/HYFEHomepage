# Member features lead acceptance

Date: 2026-12-07. Result: PASS for implementation and isolated acceptance.

## Worker route and review

The preferred FreeLLMAPI gateway was unavailable (curl 7 / HTTP 000). The user-authorized fallback used bounded `gpt-6-luna` workers for backend and UI, with separate writer checkouts. Each ticket had one bounded repair. Codex reviewed the integrated source and diff and independently ran the checks below. No provider or account configuration was changed.

Review repairs included notice template mounting, the generated profile-edit link helper, shared safe return-path scope, and test expectations for the intentional admin-only notice policy and session onboarding field. Existing unrelated files and line endings were preserved. Baseline native Git was clean; final `git diff --check` exited 0, with only Git line-ending conversion advisories.

## Independent checks

- `npm run prepare:design`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test -- --run tests/member-features-backend.test.ts`: exit 0, 5 tests.
- `npm test`: exit 0, 17 files / 156 tests.
- `npm run build`: exit 0, production build.
- `npm run seed`, `npm run smoke`, `npm run smoke:http`: exit 0 against a separate local fixture DB.
- Headless Chrome against the production build: exit 0, 63 checks, no client page exceptions. Verified desktop and mobile notice screenshots.

Browser acceptance covered initial approved-login setup, pending-role rejection, private-by-default consent, repeat login, self versus other-member editing, notice search/pagination and canonical/legacy/API authorization, administrator creation and duplicate protection, own photo upload/privacy, notice create/edit/delete, live role revocation/grant with existing sessions, self-demotion protection, and retained self-profile access after demotion.

The first browser run stopped on an ambiguous test selector matching both logout and profile-save forms. The selector was scoped to the profile form, role-update waits were made explicit, and the complete run passed against newly seeded fixtures. This was a harness repair, with no application changes after the successful final build. Private local logs/screenshots remain outside the repository under `.integration-qa`; fixture passwords are not committed.

## Deployment boundary

`hyfeadmin` creation and `vat1113` revocation were exercised only in isolated fixtures. No production DB, Blob store, account, or Vercel setting was changed. After merge and human-managed deployment/migration, follow `docs/admin-account-handoff.md` to create the real account using a human-selected password, verify it, and then revoke `vat1113`. Production rollout remains pending that deployment.
