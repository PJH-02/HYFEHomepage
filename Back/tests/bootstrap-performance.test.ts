import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { createSessionToken } from "@/lib/auth/session-token";
import { getSessionUser } from "@/lib/auth/session";
import { getIntegrationBootstrap, type IntegrationBootstrap } from "@/lib/integration/bootstrap";
import { DEFAULT_RECRUITING } from "@/lib/integration/recruiting";
import {
  getPublicBannerOverrides,
  getPublicHistory,
  getPublicRecruitingSettings,
  PUBLIC_BANNERS_TAG,
  PUBLIC_HISTORY_TAG,
  PUBLIC_RECRUITING_TAG,
  revalidatePublicContent,
} from "@/lib/integration/public-content";

type QueryLog = { sql: string; values: readonly unknown[] };
type Responder = (sql: string, values: readonly unknown[]) => unknown;
type TransactionClient = { query: (sql: string, values?: readonly unknown[]) => Promise<{ rows: unknown[] }> };
type TransactionImpl = (cb: (client: TransactionClient) => Promise<unknown>) => Promise<unknown>;

const h = vi.hoisted(() => {
  const cacheStore = new Map<string, { value: unknown; tags: string[] }>();
  const invalidations: string[] = [];
  const loadCount = { value: 0 };
  let responder: Responder | null = null;
  let transactionImpl: TransactionImpl | null = null;
  const state = {
    sessionToken: null as string | null,
    queries: [] as QueryLog[],
    bannerFails: false,
  };
  const defaultResponder: Responder = (sql) => {
    if (sql.includes("site_settings")) return [{ value: { cohort: 39, status: "SOON" } }];
    return [];
  };
  return {
    cacheStore,
    invalidations,
    loadCount,
    state,
    defaultResponder,
    setResponder: (next: Responder | null) => { responder = next; },
    getResponder: () => responder,
    setTransaction: (next: TransactionImpl | null) => { transactionImpl = next; },
    getTransaction: () => transactionImpl,
    reset() {
      cacheStore.clear();
      invalidations.length = 0;
      loadCount.value = 0;
      responder = null;
      transactionImpl = null;
      state.sessionToken = null;
      state.queries.length = 0;
      state.bannerFails = false;
    },
    clearCache() {
      cacheStore.clear();
      state.queries.length = 0;
    },
  };
});

vi.mock("next/cache", () => ({
  unstable_cache: (callback: (...args: unknown[]) => Promise<unknown>, keyParts: string[] = [], options: { tags?: string[] } = {}) => {
    const key = JSON.stringify(keyParts);
    const tags = options.tags ?? [];
    return async (...args: unknown[]) => {
      const hit = h.cacheStore.get(key);
      if (hit) return hit.value;
      h.loadCount.value += 1;
      const value = await callback(...args);
      h.cacheStore.set(key, { value, tags });
      return value;
    };
  },
  revalidateTag: (tag: string, _profile?: unknown) => {
    h.invalidations.push(tag);
    for (const [key, entry] of h.cacheStore) {
      if (entry.tags.includes(tag)) h.cacheStore.delete(key);
    }
  },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => h.state.sessionToken ? { value: h.state.sessionToken } : undefined }),
  headers: async () => ({ get: () => null }),
}));

vi.mock("@/lib/db/postgres", () => ({
  isRemoteDatabase: () => false,
  query: async (sql: string, values: readonly unknown[] = []) => {
    h.state.queries.push({ sql, values });
    const responder = h.getResponder();
    return responder ? responder(sql, values) : h.defaultResponder(sql, values);
  },
  transaction: async (callback: (client: TransactionClient) => Promise<unknown>) => {
    const implementation = h.getTransaction();
    if (implementation) return implementation(callback);
    return callback({
      query: async (sql: string, values: readonly unknown[] = []) => {
        const responder = h.getResponder();
        const rows = responder ? responder(sql, values) : h.defaultResponder(sql, values);
        return { rows: Array.isArray(rows) ? rows : [] };
      },
    });
  },
}));

vi.mock("@/lib/db/admin-repository", () => ({
  updateBanner: async (params: { bannerId: string }) => {
    if (h.state.bannerFails) throw new Error("banner not found");
    return { id: params.bannerId, pageKey: "/about", altText: "updated", overlayOpacity: 0.4 };
  },
}));

const adminRow = { id: "user-admin", login_id: "admin", name: "관리자", role: "ADMIN", session_version: 0, cohort: 39, team: "IBD", deleted_at: null };
const memberRow = { id: "user-member", login_id: "member", name: "일반회원", role: "MEMBER", session_version: 0, cohort: 39, team: "IBD", deleted_at: null };

function actorFor(role: "MEMBER" | "INTERVIEW_REVIEWER" | "ADMIN"): IntegrationBootstrap["sessionSafe"] {
  return { id: `user-${role.toLowerCase()}`, loginId: role.toLowerCase(), name: role, role, cohort: 39, team: "IBD" };
}

function categories(queries: QueryLog[]): string[] {
  const found = new Set<string>();
  for (const { sql } of queries) {
    if (sql.includes("session_version")) found.add("session");
    else if (sql.includes("site_settings")) found.add("settings");
    else if (sql.includes("member_profiles")) found.add("profiles");
    else if (sql.includes("history_events")) found.add("history");
    else if (sql.includes("alumni_profiles")) found.add("alumni");
    else if (sql.includes("schedule_events")) found.add("schedule");
    else if (sql.includes("board_type='CASE_STUDY'")) found.add("cases");
    else if (sql.includes("board_type='INTERVIEW_REVIEW'")) found.add("interviews");
    else if (sql.includes("role IN ('PENDING_USER','MEMBER','INTERVIEW_REVIEWER','ADMIN')")) found.add("applications");
    else if (sql.includes("board_type='PUBLIC_REPORT'")) found.add("reports");
    else if (sql.includes("FROM banners b")) found.add("banners");
    else found.add("other");
  }
  return [...found].sort();
}

const routes = ["/about", "/reports", "/history", "/alumni", "/lounge/interviews", "/lounge/schedule", "/admin"];

const expectedByRole: Record<string, Record<string, string[]>> = {
  VISITOR: {
    "/about": ["settings"],
    "/reports": ["reports", "settings"],
    "/history": ["history", "settings"],
    "/alumni": ["alumni", "settings"],
    "/lounge/interviews": ["settings"],
    "/lounge/schedule": ["settings"],
    "/admin": ["settings"],
  },
  MEMBER: {
    "/about": ["settings"],
    "/reports": ["reports", "settings"],
    "/history": ["history", "settings"],
    "/alumni": ["alumni", "settings"],
    "/lounge/interviews": ["settings"],
    "/lounge/schedule": ["cases", "schedule", "settings"],
    "/admin": ["settings"],
  },
  INTERVIEW_REVIEWER: {
    "/about": ["settings"],
    "/reports": ["reports", "settings"],
    "/history": ["history", "settings"],
    "/alumni": ["alumni", "settings"],
    "/lounge/interviews": ["interviews", "settings"],
    "/lounge/schedule": ["cases", "schedule", "settings"],
    "/admin": ["settings"],
  },
  ADMIN: {
    "/about": ["settings"],
    "/reports": ["reports", "settings"],
    "/history": ["history", "settings"],
    "/alumni": ["alumni", "settings"],
    "/lounge/interviews": ["interviews", "settings"],
    "/lounge/schedule": ["cases", "schedule", "settings"],
    "/admin": ["applications", "settings"],
  },
};

beforeEach(() => {
  h.reset();
});

describe("bootstrap SQL scope", () => {
  it("quantifies query categories per authored route and role", async () => {
    const actors: Array<[string, IntegrationBootstrap["sessionSafe"]]> = [
      ["VISITOR", null],
      ["MEMBER", actorFor("MEMBER")],
      ["INTERVIEW_REVIEWER", actorFor("INTERVIEW_REVIEWER")],
      ["ADMIN", actorFor("ADMIN")],
    ];
    for (const [role, actor] of actors) {
      for (const route of routes) {
        h.clearCache();
        const data = await getIntegrationBootstrap(route, {}, actor);
        expect(categories(h.state.queries), `${role} ${route}`).toEqual(expectedByRole[role][route]);
        if (route === "/lounge/interviews") {
          expect(data.cases).toEqual([]);
          expect(data.schedule).toEqual([]);
        }
      }
    }
  });

  it("keeps full applicant data on admin /admin and off /about", async () => {
    h.setResponder((sql) => {
      if (sql.includes("site_settings")) return [{ value: { cohort: 39 } }];
      if (sql.includes("role IN ('PENDING_USER','MEMBER','INTERVIEW_REVIEWER','ADMIN')")) {
        return [{ id: "applicant-1", loginId: "pending", name: "대기", cohort: 39, team: "IBD", createdAt: "2026-01-01", status: "PENDING" }];
      }
      return [];
    });
    h.clearCache();
    const about = await getIntegrationBootstrap("/about", {}, actorFor("ADMIN"));
    expect(about.applications).toEqual([]);
    expect(about.history).toEqual([]);
    expect(about.alumni).toEqual([]);
    expect(categories(h.state.queries)).toEqual(["settings"]);

    h.clearCache();
    const dashboard = await getIntegrationBootstrap("/admin", {}, actorFor("ADMIN"));
    expect(dashboard.applications).toEqual([expect.objectContaining({ id: "applicant-1" })]);
    expect(categories(h.state.queries)).toEqual(["applications", "settings"]);
  });

  it("starts independent permitted reads concurrently", async () => {
    const pendingResolvers = new Map<string, (value: unknown) => void>();
    const started: string[] = [];
    h.setResponder((sql) => {
      if (sql.includes("site_settings")) return [{ value: { cohort: 39 } }];
      if (sql.includes("board_type='CASE_STUDY'")) {
        started.push("cases");
        return new Promise((resolve) => pendingResolvers.set("cases", resolve));
      }
      if (sql.includes("schedule_events")) {
        started.push("schedule");
        return new Promise((resolve) => pendingResolvers.set("schedule", resolve));
      }
      return [];
    });
    h.clearCache();
    const request = getIntegrationBootstrap("/lounge/schedule", {}, actorFor("MEMBER"));
    expect(started.sort()).toEqual(["cases", "schedule"]);
    pendingResolvers.get("schedule")!([]);
    pendingResolvers.get("cases")!([]);
    const data = await request;
    expect(data.cases).toEqual([]);
    expect(data.schedule).toEqual([]);
  });
});

describe("request-scoped session lookup", () => {
  it("uses one parameterized safe SELECT with version, cohort and team", async () => {
    h.state.sessionToken = createSessionToken("user-member", Date.now() + 60_000, 3);
    h.setResponder((sql, values) => {
      if (!sql.includes("session_version")) return [];
      expect(values).toEqual(["user-member"]);
      return [{ ...memberRow, session_version: 3, profile_completed_at: null }];
    });
    const user = await getSessionUser();
    expect(user).toEqual({ id: "user-member", loginId: "member", name: "일반회원", role: "MEMBER", cohort: 39, team: "IBD", needsProfileSetup: true, publicConsent: false });
    expect(h.state.queries).toHaveLength(1);
    const [{ sql }] = h.state.queries;
    expect(sql).toContain("session_version");
    expect(sql).toContain("profile_completed_at");
    expect(sql).toContain("cohort");
    expect(sql).toContain("team");
    expect(sql).toContain("public_consent_at IS NOT NULL");
    expect(sql).toContain("WHERE id=$1");
    expect(sql).toContain("deleted_at IS NULL");
    expect(sql).not.toContain("password_hash");
    expect(sql).not.toContain("SELECT *");
    expect(user).not.toHaveProperty("session_version");
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("rejects missing, deleted, revoked and version-mismatched sessions", async () => {
    h.state.sessionToken = createSessionToken("user-member", Date.now() + 60_000, 0);
    h.setResponder(() => []);
    expect(await getSessionUser()).toBeNull();

    h.setResponder(() => [{ ...memberRow, deleted_at: "2026-01-01T00:00:00.000Z" }]);
    expect(await getSessionUser()).toBeNull();

    h.setResponder(() => [{ ...memberRow, deleted_at: "" }]);
    expect(await getSessionUser()).toBeNull();

    h.setResponder(() => [{ ...memberRow, session_version: 1 }]);
    expect(await getSessionUser()).toBeNull();

    h.setResponder(() => [{ ...memberRow, session_version: 0 }]);
    expect(await getSessionUser()).toMatchObject({ id: "user-member", role: "MEMBER" });

    h.setResponder(() => [{ ...memberRow, session_version: 1 }]);
    expect(await getSessionUser()).toBeNull();
  });

  it("does not share results across users or requests", async () => {
    h.setResponder((sql, values) => {
      if (!sql.includes("session_version")) return [];
      return values[0] === "user-member" ? [memberRow] : [adminRow];
    });
    h.state.sessionToken = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await getSessionUser())?.id).toBe("user-member");
    h.state.sessionToken = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect((await getSessionUser())?.id).toBe("user-admin");
  });
});

describe("public content cache", () => {
  it("reuses values and invalidates only the requested tag", async () => {
    h.setResponder((sql) => {
      if (sql.includes("site_settings")) return [{ value: { cohort: 39 } }];
      if (sql.includes("history_events")) return [{ id: "history-1" }];
      if (sql.includes("FROM banners b")) return [{ pageKey: "/about", altText: "banner", overlayOpacity: 0.4 }];
      return [];
    });
    await getPublicRecruitingSettings();
    await getPublicRecruitingSettings();
    await getPublicHistory();
    await getPublicHistory();
    await getPublicBannerOverrides();
    await getPublicBannerOverrides();
    expect(h.loadCount.value).toBe(3);
    expect(h.state.queries).toHaveLength(3);

    revalidatePublicContent([PUBLIC_RECRUITING_TAG]);
    expect(h.invalidations.some((tag) => tag.startsWith(`${PUBLIC_RECRUITING_TAG}:`))).toBe(true);
    await getPublicRecruitingSettings();
    await getPublicHistory();
    await getPublicBannerOverrides();
    expect(h.loadCount.value).toBe(4);
  });

  it("namespaces keys with adapter, version and no plaintext connection string", async () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://user:super-secret@example.test/db";
    try {
      h.clearCache();
      await getPublicHistory();
      const keys = [...h.cacheStore.keys()].join(" ");
      expect(keys).toContain("v1");
      expect(keys).toContain("local-");
      expect(keys).not.toContain("super-secret");
      expect(keys).not.toContain("postgresql://");
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });

  it("keeps public cache loaders free of request and session APIs", async () => {
    const source = await readFile(new URL("../src/lib/integration/public-content.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/next\/headers/);
    expect(source).not.toContain("getSessionUser");
    expect(source).not.toMatch(/\bcookies\s*\(/);
    expect(source).not.toMatch(/\bheaders\s*\(/);
  });
});

describe("admin write invalidation", () => {
  it("invalidates recruiting after a successful settings write", async () => {
    h.state.sessionToken = createSessionToken("user-admin", Date.now() + 60_000, 0);
    h.setResponder((sql) => sql.includes("session_version") ? [adminRow] : []);
    const { PATCH } = await import("@/app/api/admin/settings/route");
    const response = await PATCH(new Request("http://localhost/api/admin/settings", {
      method: "PATCH",
      headers: { host: "localhost", origin: "http://localhost", "content-type": "application/json" },
      body: JSON.stringify({ key: "recruiting", value: DEFAULT_RECRUITING }),
    }));
    expect(response.status).toBe(200);
    expect(h.invalidations.some((tag) => tag.startsWith(`${PUBLIC_RECRUITING_TAG}:`))).toBe(true);
  });

  it("does not invalidate when the settings write is rejected", async () => {
    h.state.sessionToken = createSessionToken("user-admin", Date.now() + 60_000, 0);
    h.setResponder((sql) => sql.includes("session_version") ? [adminRow] : []);
    const { PATCH } = await import("@/app/api/admin/settings/route");
    const response = await PATCH(new Request("http://localhost/api/admin/settings", {
      method: "PATCH",
      headers: { host: "localhost", origin: "http://localhost", "content-type": "application/json" },
      body: JSON.stringify({ key: "recruiting", value: {} }),
    }));
    expect(response.status).toBe(400);
    expect(h.invalidations).toEqual([]);
  });

  it("invalidates banners after a successful mutation and not after a failure", async () => {
    h.state.sessionToken = createSessionToken("user-admin", Date.now() + 60_000, 0);
    h.setResponder((sql) => sql.includes("session_version") ? [adminRow] : []);
    const { POST } = await import("@/app/api/admin/banners/[id]/route");
    const request = () => new Request("http://localhost/api/admin/banners/banner-home", {
      method: "POST",
      headers: { host: "localhost", origin: "http://localhost", "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ altText: "updated", overlayOpacity: 0.4 }),
    });
    const context = { params: Promise.resolve({ id: "banner-home" }) };
    expect((await POST(request(), context)).status).toBe(200);
    expect(h.invalidations.some((tag) => tag.startsWith(`${PUBLIC_BANNERS_TAG}:`))).toBe(true);

    h.invalidations.length = 0;
    h.state.bannerFails = true;
    await expect(POST(request(), context)).rejects.toThrow("banner not found");
    expect(h.invalidations).toEqual([]);
  });
});
