# Signup inline feedback and deployment error diagnosis

Objective: fix signup ID availability result hidden below field, password visibility controls missing after mock-handler extraction, live confirmation mismatch feedback, and generic signup error hiding API validation errors. Preserve original Front markup/CSS and all auth/approval policies.

Worker: debug route opencode/deepseek-v4.1-flash-free. One writer in this repository; lead only reads while worker runs.

Allowed paths: Back/src/lib/frontend/adapters.js, generated runtime outputs via npm run sync:design, Back/src/app/api/auth/signup/route.ts, Back/src/lib/integration/repository.ts if needed, focused tests under Back/tests, this ticket/result record. No Front edits, no credentials, no cloud calls, no production signup requests, no deployment/push/merge.

Instructions:
- Use existing field__helper and is-error/is-ok classes for inline ID messages. Success helper must be visible, reset stale availability on ID edits, ignore stale in-flight results, clear checked ID on failed checks.
- Restore [data-pw] toggle behavior removed with mock-auth section, update aria-label/pressed, no duplicate toggles. Both signup password fields and login should work.
- On password and confirmation input/blur, show mismatch inline and clear when matching; do not alert. Preserve values.
- Align client/server signup validation (name length 2-20, ID 4-16 alnum, password 8-128 letters+digits, email <=254, cohort 0 through current cohort including 0). Return safe Korean message and fieldErrors for validation errors, retain errors compatibility if needed. Map these into existing helpers; no popup fallbacks for signup.
- Never expose raw DB error/PII/credentials. Unexpected signup failures must return 500 with safe message; log only safe known database code/class if helpful. Duplicate conflicts 409; malformed JSON/body 400. Do not claim production root cause without evidence.
- Investigate actual local valid signup persistence and existing tests, preserve approval pending. Add focused regressions for response validation/errors and browser adapters using existing tools/dependencies; no new dependency.

Acceptance commands: cd Back && npm run sync:design && npm run verify:design && npm run typecheck && npm test. Headless local DOM runtime verification if possible, no CUA. Record real exit codes and any unverified production boundary in docs/tickets/signup-feedback-result.md. Do not commit.
