# Article/navigation correction review

User request (2026-12-01): use the new frontend for report/interview details, preserve the report list on return, and allow ordinary approved members to read interviews.

## Reproduction before changes

Headless local browser, ordinary `member` demo account:
- `/reports`: 10 rows.
- Open `/reports/post-team-ib-1`: legacy `.siteHeader` present.
- Click 목록: URL becomes `/reports?category=market`, only 4 rows.
- `/lounge/interviews`: redirects to `/login?status=forbidden`.

## Scope and decisions

Existing Front files/styles remain unchanged. Detail contents will use the same authored shell and design tokens. Preserve report privacy, attachment checks, interview noindex/no-store, watermark and audit. Latest user clarification requires an explicit per-member grant for both reading and writing. Existing INTERVIEW_REVIEWER tier represents an approved member with that grant; ADMIN is also allowed. Plain MEMBER stays ungranted. Existing ownership checks apply to edit/delete. Admin UI labels make the grant and revoke action explicit.

## Worker evidence

- First attempt: `opencode/deepseek-v4.1-flash-free`, debug route. Artifact directory `/home/pjh/.local/state/codex-opencode/runs/debug.5SwNnkbw`. No model/tool output or code changes after several minutes; owned process stopped. Actual worker exit 143. Baseline and final diff-check exit 0. This attempt is not accepted implementation evidence.
- User-authorized fallback: `gpt-6-luna`, isolated `.integration-features` clone. Lead retains architecture/security decisions and independent acceptance. Existing dirty source snapshots and old dependencies were preserved before preparation; active dependencies are read-only symlinked to main.

## Acceptance

PENDING implementation review, typecheck/tests, and real list → detail → list navigation for report and authorized-member interviews. No commit/push/deploy performed for this correction yet.

## Final lead acceptance

- Latest requirement: selected approved members receive both reading and writing through the existing interview grant tier; no automatic grant for all members.
- Native fallback reached its usage limit after partial frontend work. Free OpenCode repair `debug.INJCAjEA` completed with actual worker exit 0 and baseline/final diff-check 0.
- Lead imported only frontend-scoped changes, retained backend ownership, scoped protection CSS, aligned return-query bounds with the report API, clarified admin grant labels, and fixed process-local PGlite sharing after a real cross-route stale-role failure.
- Independent final acceptance: 95 unit tests / 10 files, typecheck, design verifier, clean production build, seed/smoke/HTTP smoke, and 27 real production browser checks PASS. Original Front files unchanged. No cloud changes.
- Report navigation conserves all 10 fixture rows and explicit team filters. Authorized ordinary member can create a review through the real form and read its authored detail. Revocation is reflected without signing out. Test record and role changes were cleaned up.

**PASS.** See `docs/integration-acceptance.md` for the final validation boundary.
