# Homepage integration and independent acceptance

## Objective
Complete the integration plan using immutable `Front/**` as the visual source. Preserve authored HTML element hierarchy, classes, IDs, CSS, fonts, images and non-mock interactions. Only routing, actual data, authentication/authorization, uploads and explicitly documented prototype seams may change.

## Ownership and allowed paths
Codex lead owns architecture, integration and independent acceptance. Feature workers write only their isolated clones; the DB foundation writer has handed back the main checkout. Lead may integrate reviewed changes in `Back/**`, CI and documentation. Never modify `Front/**`, the old `HYFE_website` application, live resources or credentials. No Vercel/browser administration. Push is authorized only after full integration acceptance; no merge or deployment.

## Integration work
- Combine row SQL/ordered migrations, backend feature APIs and the exact source port without replacing another worker's package dependencies.
- Wire the server bootstrap to authorized current DB data and convert it to the original renderer fields. Escape untrusted text and attributes.
- Preserve legacy team, notice, market, interview and admin functionality under canonical `/lounge/*` routes; retain permanent redirects from old member subpaths. `/member` is public.
- Gate protected navigation, pages and APIs. Verify current DB roles and session versions. Make private responses uncacheable and unindexable.
- Ensure private report detail, lists, attachment metadata and downloads enforce visibility. Profile photos must use private storage and consent/ownership checks.
- Run migrations during the Vercel build command. Local development/test adapters must be explicit; production must fail closed on absent required configuration.
- Retain original report/recruitment attachments and administrative workflows. Document user-operated cloud configuration and safe cutover.

## Acceptance criteria and exact commands
Run from `Back` with Node 22, `HYFE_DB_ADAPTER=local`, `HYFE_STORAGE_ADAPTER=local`, and a local-only `AUTH_SECRET`:

1. `npm ci`
2. `npm run sync:design`
3. `npm run verify:design`
4. `npm run typecheck`
5. `npm test`
6. `npm run seed`
7. `npm run build`
8. `npm run smoke`
9. `npm run smoke:http`

Independently verify actual HTTP signup/approval/profile persistence, private content denial, role changes, CS/schedule linkage, photo validation and consent. Compare source and Next.js pages at desktop/mobile viewports using a fresh headless test context with matched data. Record data differences separately from layout differences; never claim pixel parity based only on hashes. Verify `git diff e0f3b07 -- Front` is empty and `git diff --check` introduces no diagnostics. Record real exit codes, provider fallback, limitations and final PASS/FAIL/BLOCKED. Do not push on partial acceptance.
