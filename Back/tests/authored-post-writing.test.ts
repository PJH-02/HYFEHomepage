import { beforeEach, describe, expect, it, vi } from "vitest";
import { authoredWriteAction } from "@/components/frontend/authored-actions";
import { mapReportRow } from "@/lib/integration/frontend-mapper";
import { normalizeReportSubKind } from "@/lib/integration/repository";

const h = vi.hoisted(() => ({
  queries: [] as Array<{ sql: string; values: readonly unknown[] }>,
  rows: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionUser: async () => null,
}));

vi.mock("@/lib/db/postgres", () => ({
  query: async (sql: string, values: readonly unknown[] = []) => {
    h.queries.push({ sql, values });
    if (sql.includes("count(*)::int AS total")) return [{ total: h.rows.length }];
    if (sql.includes("GROUP BY")) return [{ team: "RESEARCH", count: h.rows.length }];
    if (sql.startsWith("SELECT id,board_type")) return h.rows;
    return [];
  },
  transaction: async () => {
    throw new Error("transaction is not used by report GET tests");
  },
}));

beforeEach(() => {
  h.queries.length = 0;
  h.rows = [];
});

describe("report subKind aliases", () => {
  it("normalizes canonical values, aliases and displayed labels", () => {
    const cases: Array<[string, string]> = [
      ["corporate", "corporate"], ["기업", "corporate"], ["company", "corporate"],
      ["industry", "industry"], ["산업", "industry"],
      ["ipo", "IPO"], ["M&A", "M&A"],
      ["macro", "macro"], ["매크로", "macro"],
      ["product", "product"], ["상품", "product"],
      ["ap", "AP"], ["MM", "MM"], ["fe", "FE"],
    ];
    for (const [input, canonical] of cases) expect(normalizeReportSubKind(input)).toBe(canonical);
    expect(normalizeReportSubKind("unknown")).toBeNull();
    expect(normalizeReportSubKind("  ")).toBeNull();
  });

  it("maps new team classifications to the authored display labels", () => {
    const cases: Array<[string, string]> = [
      ["macro", "매크로"], ["product", "상품"],
      ["AP", "AP"], ["MM", "MM"], ["FE", "FE"],
      ["ap", "AP"], ["mm", "MM"], ["fe", "FE"],
    ];
    for (const [subKind, label] of cases) {
      const row = mapReportRow({
        id: "report-1", team: "DERIVATIVES", subKind, title: "제목",
        createdAt: "2026-01-01T00:00:00Z", visibility: "PUBLIC",
      });
      expect(row.kind).toBe(label);
    }
  });

  it("filters API records and totals by canonical or displayed labels", async () => {
    h.rows = [{
      id: "report-1", boardType: "PUBLIC_REPORT", category: "corporate", visibility: "PUBLIC",
      team: "RESEARCH", subKind: "macro", subject: "", title: "매크로 리포트", authorId: "user-admin",
      viewCount: 0, downloadCount: 0, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
    }];
    const { GET } = await import("@/app/api/reports/route");
    const response = await GET(new Request("http://localhost/api/reports?subKind=" + encodeURIComponent("매크로")));
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.records[0].kind).toBe("매크로");

    const countQuery = h.queries.find((entry) => entry.sql.includes("count(*)::int AS total"));
    expect(countQuery?.values).toContain("macro");
    expect(countQuery?.sql).toContain("lower(COALESCE(NULLIF(sub_kind,'')");
    const listQuery = h.queries.find((entry) => entry.sql.startsWith("SELECT id,board_type"));
    expect(listQuery?.values).toContain("macro");
  });
});

describe("authored writing actions", () => {
  it("allows only admins to create public reports", () => {
    expect(authoredWriteAction("/reports", "ADMIN")).toEqual({ href: "/reports/new", label: "공개 레포트 작성" });
    expect(authoredWriteAction("/reports", "INTERVIEW_REVIEWER")).toEqual({ href: "/reports/team/new", label: "팀 자료 작성" });
    expect(authoredWriteAction("/reports", "MEMBER")).toEqual({ href: "/reports/team/new", label: "팀 자료 작성" });
    expect(authoredWriteAction("/reports", "PENDING_USER")).toBeNull();
    expect(authoredWriteAction("/reports", null)).toBeNull();
  });

  it("allows interview writing only for reviewers and admins", () => {
    expect(authoredWriteAction("/lounge/interviews", "ADMIN")).toEqual({ href: "/lounge/interviews/new", label: "후기 작성" });
    expect(authoredWriteAction("/lounge/interviews", "INTERVIEW_REVIEWER")).toEqual({ href: "/lounge/interviews/new", label: "후기 작성" });
    expect(authoredWriteAction("/lounge/interviews", "MEMBER")).toBeNull();
    expect(authoredWriteAction("/lounge/interviews", "PENDING_USER")).toBeNull();
  });

  it("shows one Case Study writing action for every approved member role", () => {
    for (const role of ["MEMBER", "INTERVIEW_REVIEWER", "ADMIN"] as const) {
      expect(authoredWriteAction("/lounge/case-study", role)).toEqual({ href: "/lounge/case-study/new", label: "Case Study 작성" });
    }
    expect(authoredWriteAction("/lounge/case-study", "PENDING_USER")).toBeNull();
    expect(authoredWriteAction("/lounge/case-study", null)).toBeNull();
  });

  it("does not add list actions to detail or editor routes", () => {
    for (const pathname of ["/reports/new", "/reports/abc/edit", "/lounge/interviews/new", "/lounge/interviews/abc/edit"]) {
      expect(authoredWriteAction(pathname, "ADMIN")).toBeNull();
    }
  });
});
