# Shared local database across Next route module contexts

Objective: real browser grant test shows admin role update succeeds but another route sees stale MEMBER data. Module-local backendPromise allows separate PGlite engines against the same disk directory across Next route/hot-reload contexts. Keep a process-owned shared local backend promise per absolute data directory (or test cwd), preserving Neon behavior and current SQL semantics.

Allowed: Back/src/lib/db/postgres.ts, new Back/tests/database-singleton.test.ts, this record. Lead direct bounded review fix: delegation overhead exceeds a small cache/lifecycle correction after independent runtime reproduction. Do not change schema, packages, Front files, production configuration, or automatically reset existing databases.

Acceptance: imports after vi.resetModules share a temporary table; close resets cache; all unit/type checks; actual cross-route grant/read/write/revoke in browser. Prior local DB directories remain preserved; clean demo preview initialized separately after stopping owned server only.

Commands: cd Back && npm test -- tests/database-singleton.test.ts tests/integration-features.test.ts; npm run typecheck; full suite after fix; headless article-navigation.cjs against local preview.
