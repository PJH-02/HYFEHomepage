# Front exact-preservation port result

## Worker and scope

OpenCode and the preferred GLM gateway were unavailable, so this bounded frontend work used the user-authorized `gpt-6-luna` fallback. Changes were made in the isolated `.integration-front` clone, not the main checkout. No commits, pushes, remote services, Vercel, or user browser were used. `Front/**` remains untouched by this worker.

Frontend files added/changed are limited to the ticket's authored-template renderer, layouts/routes, bootstrap/adapters, design sync/verification scripts, preserved asset mirrors, package metadata, and this result note. The clone already contained broader unrelated dirty changes; this worker did not edit their paths.

## Implementation

- Added generated authored markup and original vanilla runtime with narrow, fail-on-missing-source seams. React parses authored markup without adding a wrapper. Original design CSS and image assets are mirrored under `Back/public/design`; legacy styles are mirrored separately.
- Added authored route wrappers, route-aware server role checks, original-shell frontend runtime, and adapters for login/signup/account lookup/password reset request/logout/profile save/photo/admin approvals/report visibility.
- Removed mock-only authentication, fake file downloads and fixture state; preserved authored public history/alumni/recruiting defaults when no live replacement is supplied. Added safe opaque report/profile IDs and escaped dynamic interpolation.
- Kept visitor member-navigation DOM absent, retained source-form enter-key behavior, and scoped profile editor requests to `/member/edit`. Missing legacy profiles receive a safe session-based edit seed and can be created through the profile API.
- The banner record is not yet wired through the frontend bootstrap; the authored default banner image/opacity remains unchanged. Lead integration should pass only explicitly configured banner overrides.
- Text asset hashes are computed after LF canonicalization for checkout portability; copied authored CSS bytes and binary image hashes are checked as raw bytes. Embedded body source is canonical LF. `Front/**` is neither rewritten nor normalized.

## Verification evidence

- `npm run sync:design`: exited 0; synchronized 69 source assets.
- `npm run verify:design`: exited 0; stylesheet bytes, token/component bytes, canonical authored-body structure, text-source hashes, and copied image hashes passed.
- `npm run typecheck`: exited 0 after profile and newline changes.
- `node --check src/lib/frontend/generated/runtime.js`: exited 0.
- Scoped `git -c core.autocrlf=true diff --check` on frontend files: exited 0.
- Earlier full `npm test`: 42/42 passed (4 files), before the final narrow adapter/newline changes; design verifier and typecheck were rerun after those changes.
- Earlier `npm run build`: completed successfully before the final profile adapter and newline-only generator/verifier changes. The production preview uses that stable build artifact.
- Local production preview at `http://127.0.0.1:3017`; `curl /about` returned HTTP 200 (262,716 bytes). Lead owns screenshot/DOM regression and final combined build/acceptance.

## Remaining integration seams

- Bootstrap currently returns empty `interviews`, `cases`, schedule and profiles in this worker's source snapshot. Lead's richer integration bootstrap must map real records and explicit banner overrides.
- Auth reset confirmation and profile/admin endpoint shapes must be confirmed against the lead's final API worker; profile save/photo are re-fetched after mutation.
- Interview/case detail and create/edit affordances, report editor/create metadata, schedule/admin write forms, and fully live member search/list filtering remain for lead integration. Do not treat these as complete from this frontend adapter pass.
- Final pixel/DOM parity, anonymous/pending/member/reviewer/admin route checks, dynamic fixture comparisons, and a clean post-integration build remain lead acceptance items. No pixel-perfect claim is made here.
