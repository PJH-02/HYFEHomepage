# Front → Fork Sync → Build → Deploy Pipeline — Verification Result

## Branch & Baseline
- Base: `origin/main` (`ea704ae`, `https://github.com/PJH-02/HYFEHomepage.git`)
- Working branch: `feat/front-sync-pipeline`
- Upstream reference: `upstream/main` (`8317911`, `https://github.com/Sunnyhan5651/HYFE_Homepage.git`) — not merged into `Back/` or `feat/front-sync-pipeline`.
- `Front/design/*` in repository: unmodified (`git diff --name-only -- Front/design` is empty).
- Generated directories (`Back/public/design/`, `Back/public/legacy/`, `Back/src/lib/frontend/generated/`): untracked via `git rm -r --cached` and ignored via `Back/.gitignore`; regenerated automatically during `prepare:design` (`predev`, `prebuild`, `vercel-build`, and CI).
- `Back/vercel.json` `ignoreCommand`: `bash scripts/vercel-ignore-build.sh` (35 characters ≤ 256).

## Verification Commands & Exit Codes (Executed in `Back/` via WSL Node v22.22.0)

| Check | Command | Exit Code | Result |
|---|---|---|---|
| Front sync & contract verify | `npm run prepare:design` | `0` | Synced 69 source assets from `Front/design`; all CSS, image, body, contract, and prototype-strip checks passed. |
| TypeScript check | `npm run typecheck` | `0` | `tsc --noEmit` passed with 0 errors. |
| Full test suite | `npm test` | `0` | 13 test files passed, **117 / 117** tests passed (duration 85.10s), including `tests/integration-features.test.ts` (22/22; private-report test 4652ms) and `tests/front-sync-pipeline.test.ts` (5/5). |
| Production Next.js build | `npm run build` | `0` | `prebuild` ran `prepare:design` automatically, then `next build` compiled and generated 55 static/dynamic routes. |
| Smoke verification | `npm run smoke` | `0` | Routes, policy invariants, seed roles, and audit append-only shape verified. |

## Pipeline & Contract Test Coverage (`Back/tests/front-sync-pipeline.test.ts`, isolated temp directories)
1. **Front text, CSS, and image sync**: Modifying `home.html` text & inline CSS, `tokens.css`, an existing image (`hero.png`), and adding a new image (`custom-banner-test.png`) in an isolated copy of `Front/design` propagated into generated `home.html`, `source.ts`, `home.css`, `tokens.css`, `mockup/img/`, and `source-sha256.json`.
2. **DOM contract failure**: Removing `#signupForm`, `#suIdCheck`, `[data-pw="suPw"]`, `#loginForm`, and `#rptBody` caused `validateDesignContract` and `syncDesign` to fail with explicit errors naming each missing element.
3. **No duplicate prototype vs live handlers**: Verified generated `home.js` strips prototype `loginForm.addEventListener`, `signupForm.addEventListener`, `findIdForm.addEventListener`, `findPwForm.addEventListener`, `SAMPLE_DOCX`, and `samplePdf`, while `runtime.js` registers `/api/auth/login` and `/api/auth/signup` once via `installLiveAdapters()`.
4. **Vercel ignore script (`Back/scripts/vercel-ignore-build.sh`)**: Verified from `Back/` cwd in a temp repo: Front-only commit → exit `1`; Back-only commit → exit `1`; docs-only commit → exit `0`; missing, all-zero, or invalid SHA → exit `1`.
5. **Upstream Front sync script (`.github/scripts/sync-upstream-front.sh`)**: Verified against temp bare `origin` and `upstream` repos: no Front changes → `status=no_changes`; upstream `Front/` + conflicting `Back/` change → `status=synced` updating `Front/` only, preserving fork `Back/`, and recording `Upstream-Commit` SHA; re-running on same upstream commit → `status=already_synced` without creating a duplicate commit.

## External Items Not Executed / Pending Human Verification
- GitHub Actions workflow execution (`Sync Upstream Front` schedule/`workflow_dispatch`, PR creation with `GITHUB_TOKEN` or `SYNC_PR_TOKEN`, and `Back CI` `workflow_call`) on `PJH-02/HYFEHomepage` has not been triggered in this task and requires human repository settings verification per [manual-vercel-github-setup.md](../manual-vercel-github-setup.md).
- Vercel dashboard settings (including **"Include source files outside of the Root Directory in the Build Step"**) and live production deployment on `https://hyfe-homepage.vercel.app/` were not accessed or modified per task constraints.
