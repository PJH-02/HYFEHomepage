import { afterAll, expect, it, vi } from "vitest";

afterAll(async () => {
  await (await import("@/lib/db/postgres")).closeDatabase();
});

it("shares local session state across separately loaded route modules and resets it on close", async () => {
  const first = await import("@/lib/db/postgres");
  await first.query("CREATE TEMP TABLE shared_route_state(value integer)");
  await first.query("INSERT INTO shared_route_state VALUES (37)");
  vi.resetModules();
  const second = await import("@/lib/db/postgres");
  expect(await second.query("SELECT value FROM shared_route_state")).toEqual([{ value: 37 }]);
  await second.closeDatabase();
  const result = await first.query<{ absent: boolean }>("SELECT to_regclass('pg_temp.shared_route_state') IS NULL AS absent");
  expect(result[0].absent).toBe(true);
}, 60_000);
