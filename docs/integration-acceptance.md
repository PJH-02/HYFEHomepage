# Integration acceptance — 2026-12-01

**PASS — code and local acceptance.** Production cloud configuration/cutover remain user-operated. No deployment, live Neon migration, Blob account change, or live mail delivery was performed.

## Delivered behavior

- Authored Front pages run in Next.js without changing `Front/**`. Original markup, CSS, fonts, assets, IDs/classes and non-mock interactions are retained, with documented data/auth/routing/upload seams.
- Transactional row SQL, versioned migrations, signup/login/recovery/session revocation, consented profiles/private photos, reports, interviews, Case Study/schedule, and existing member/admin tools are integrated.
- Report and interview details use the authored header, hero, typography and footer. Report list buttons preserve explicit filters/page and do not infer `category=market` from the post type.
- Interview access is an explicit member grant: the existing `INTERVIEW_REVIEWER` tier means an approved member permitted to read and write; ADMIN is also allowed. Plain MEMBER sees an authored permission notice. `/admin/users` exposes clear grant/revoke labels. Existing login sessions observe the database role change immediately; author/admin editing rules remain.
- Local PGlite uses a process-owned shared engine per directory across separately loaded Next route modules. This fixes stale cross-route permission/profile data and concurrent local engine instances. Neon behavior remains unchanged.

## Independent evidence

| Check | Result |
|---|---|
| `npm run sync:design`, `npm run verify:design` | PASS; authored body seams, CSS/image bytes and canonical source hashes |
| Separate LF-only source/mirror verification | PASS; Linux/Windows checkout portability |
| `npm run typecheck` | PASS |
| `npm test` | PASS: **95 tests, 10 files** |
| Local engine regression before/after | Old code fails with missing shared temporary table; fixed code passes; related 23 checks pass |
| Production build | PASS, no warnings, including migration tracing |
| `npm run seed`, `npm run smoke` | PASS in isolated local build workspace |
| `npm run smoke:http` after seed (CI order) | PASS: public routes and anonymous API gates |
| Production browser workflow | PASS: **27 checks**, no runtime errors, desktop/mobile detail checks and no mobile horizontal overflow |
| `npm audit --omit=dev` | Zero vulnerabilities at the dependency refresh checkpoint; dependency manifest/lock unchanged since that audit |
| Source snapshot comparison | Production build `src/**` matches main checkout byte-for-byte |
| Git preservation/whitespace | Original Front and integration plan unchanged against `e0f3b07`; diff checks pass |

The browser workflow reproduced the original 10 → 4 report bug, then verified 10 → detail → 10, selected-team retention, ungranted member notice/API denial, admin UI grant, authorized member list/detail, actual form creation, reopening the saved post through the member hub/list, and immediate grant revocation. Test records were deleted and the demo member's original role restored.

Earlier same-input screenshot checks covered `/about`, `/login`, `/signup`, `/curriculum`, `/recruiting` at 1440×900 and 390×844: all 10 had zero visible DOM/geometry/selected-style differences and no JavaScript errors. Eight were pixel-identical; desktop login/signup differed in 1/3 pixels by one RGB channel level. Real database records replace prototype fixtures; universal pixel identity is not claimed.

## Verification setup and boundaries

Production builds used a source-identical snapshot outside Git so the preview could remain available. QA-only configuration widens Turbopack resolution for the read-only shared dependency symlink and separates the final artifact directory. Neither setting is added to the application's deployment configuration. Prior incomplete local DB directories and development caches were preserved; demo databases were initialized separately. Use one local server per PGlite directory.

The Windows-to-WSL development watcher did not observe some host-side copies; acceptance therefore used a freshly loaded production build rather than stale dev output. The preview is at `http://127.0.0.1:3000` with local demo data.

Worker provenance: preferred GLM gateway was unavailable; authorized native `gpt-6-luna` fallback produced bounded work and later reached its usage limit. Free OpenCode `opencode/deepseek-v4.1-flash-free` completed the bounded debug/refactor work. The article repair exited 0 with baseline/final diff-check 0. Codex independently reviewed scope/security, corrected scoped styles and return-query bounds, implemented the local engine sharing correction, and executed the checks above. Historical worker notes describe their isolated checkpoints; this combined acceptance supersedes their pending-seam notes.

Follow `docs/manual-cloud-setup.md` for Vercel Root Directory `Back`, Node 22, `npm ci`, `npm run vercel-build`, Neon/private Blob/mail configuration and cutover. Stop the old snapshot writer and back up the database before sharing a migrated production database.

Final handoff: generated development route types also checked. Page entries wrap FrontendPage with a zero-argument page function so Next PageProps validation does not interpret the internal article prop as route props; emitted markup is unchanged. Typecheck, authored-source verification, unit suite and production build rerun after this bounded correction.
