# Executive term vs entry cohort

Objective: faithfully represent original EXEC[39] member gen=37: executive service cohort and entry cohort are separate. Preserve Front DOM/CSS/JS and current behavior for old records.

Allowed paths:
- Back/src/lib/db/migrations/0003_executive_cohort.sql (new additive migration only; never change prior SQL)
- Back/src/lib/integration/bootstrap.ts, frontend-mapper.ts
- Back/src/app/api/admin/profiles/route.ts, [id]/route.ts
- Back/src/app/admin/profiles/page.tsx
- Back/src/components/admin/ProfileManager.tsx
- Back/tests/frontend-mapper.test.ts
- docs/tickets/executive-cohort-result.md

Implementation:
1. Add nullable executive_cohort INTEGER CHECK null or 0..99 to member_profiles. Existing entry cohort unchanged, no backfill.
2. Admin-only create/PATCH accepts optional executiveCohort integer 0..99 or null. Strictly reject strings/NaN/out of range. Omitted PATCH preserves old value; explicit null clears. Existing cohort validation retained. Admin list/detail/server profile page return executiveCohort.
3. Add optional nullable executiveCohort to admin manager draft, blank/select/save and separate field labeled 임원 활동 기수. Existing 기수 label clarify 입회 기수. This is a separate legacy admin tool; never edit authored Front or new authored profile form. Null means same cohort fallback for compatibility.
4. Bootstrap SELECT includes executiveCohort. PEOPLE indexed by entry cohort, each person gen=entry cohort. EXEC indexed by executiveCohort ?? entry cohort. Ensure executive 39 entry37 has EXEC[39][0].gen===37. Preserve ownership IDs/safe serialization. profiles safe array includes field. Keep 0 distinct from null.
5. Meaningful mapper regression: service39/entry37; zero service0; existing no service uses old grouping. No unrelated formatting/refactors, no package changes or backend/API features outside scope.

Tests in isolated clone: cd Back && npm run typecheck && npm test -- tests/frontend-mapper.test.ts
Record true exit codes, selected model, changes, blockers. Do not commit/push/deploy, use browser, read secrets, delegate recursively or touch other paths. Lead independently reviews and runs API/DB/full acceptance. Source snapshot copied from main; prior worker diffs preserved outside repository.
