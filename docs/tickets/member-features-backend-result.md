# Member backend implementation result

## Worker and scope

- Implemented by the authorized Codex-native fallback (`gpt-6-luna`) after the FreeLLMAPI route returned curl exit 7 / HTTP 000.
- Backend-only scope: onboarding migration/session/login/profile APIs, notice policy and routes, admin account creation, and focused backend tests.
- No production credentials, external accounts, live database, or account mutation were used. `hyfeadmin` was created only as an isolated local fixture.

## Changes

- Added migration `0007_member_onboarding.sql`; it marks only existing profiles with valid names and departments complete and leaves public-consent fields unchanged.
- Added `needsProfileSetup` to session and login user data, a top-level `redirectTo` when setup is required, and onboarding status fields to `/api/profile/me`.
- Added transactional self-setup completion and `/api/admin/users` account creation with live actor-role validation, collision checks, password hashing, and an audit event without secrets.
- Hardened admin account request parsing against null/array/primitive JSON, trimmed legacy name fallbacks, and enabled explicit setup to restore a soft-deleted own profile with private fields reset. Ordinary profile patches do not restore soft-deleted rows.
- Restricted member notice creation and edits/deletes to admins across legacy, canonical, and generic post routes.
- Added isolated integration coverage for migration backfill, profile setup validation and rollback, login redirect data, admin account creation/login/collision behavior, actor revalidation, role revocation, and notice authorization.

## Verification

- `npm run typecheck` — PASS, exit 0 (Node 22.22.0 WSL).
- `npm test -- --run tests/member-features-backend.test.ts` — PASS, exit 0; 5 tests.
- `npm test -- --run tests/member-features-backend.test.ts tests/domain-policy.test.ts` — PASS, exit 0; 28 tests across 2 files.
- `git diff --check` — PASS; Git reported existing LF-to-CRLF conversion notices for the profile/session files, with no whitespace diagnostics.

## Acceptance status

- Backend ticket implementation: PASS, pending lead's independent review and UI integration/whole-application verification.
- Actual production creation of `hyfeadmin` is deferred until the new API is deployed and separately authorized. Existing `vat1113` behavior was verified only with an isolated fixture.
