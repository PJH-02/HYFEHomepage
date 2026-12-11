import { describe, expect, it } from "vitest";
import { authoredDetailContext, isAuthoredEditorPath, isFrontendPath, normalizeAuthoredPath, safeReportReturnTo, safeReturnTo } from "@/lib/navigation/frontend-paths";

describe("authored route normalization", () => {
  it("maps report and interview detail routes onto their authored list path", () => {
    expect(normalizeAuthoredPath("/reports/abc-123")).toBe("/reports");
    expect(normalizeAuthoredPath("/reports/abc-123/")).toBe("/reports");
    expect(normalizeAuthoredPath("/lounge/interviews/abc-123")).toBe("/lounge/interviews");
    expect(normalizeAuthoredPath("/lounge/interviews/abc-123/")).toBe("/lounge/interviews");
  });

  it("maps authored new and edit routes onto their authored list path", () => {
    const editors: Array<[string, string]> = [
      ["/reports/new", "/reports"],
      ["/reports/new/", "/reports"],
      ["/reports/team/new", "/reports"],
      ["/reports/abc-123/edit", "/reports"],
      ["/lounge/interviews/new", "/lounge/interviews"],
      ["/lounge/interviews/abc-123/edit", "/lounge/interviews"],
      ["/lounge/notices/new", "/lounge/notices"],
      ["/lounge/notices/abc-123/edit", "/lounge/notices"],
      ["/lounge/case-study/new", "/lounge/case-study"],
      ["/lounge/case-study/abc-123/edit", "/lounge/case-study"],
    ];
    for (const [path, normalized] of editors) {
      expect(normalizeAuthoredPath(path)).toBe(normalized);
      expect(isFrontendPath(path)).toBe(true);
      expect(isAuthoredEditorPath(path)).toBe(true);
    }
  });

  it("keeps reserved legacy and unrelated edit routes out of the authored editors", () => {
    for (const path of ["/reports/industry", "/reports/session", "/reports/recruiting"]) {
      expect(normalizeAuthoredPath(path)).toBe(path);
      expect(isFrontendPath(path)).toBe(false);
      expect(isAuthoredEditorPath(path)).toBe(false);
    }
    expect(normalizeAuthoredPath("/reports/industry/edit")).toBe("/reports/industry/edit");
    expect(isFrontendPath("/reports/industry/edit")).toBe(false);
    expect(isAuthoredEditorPath("/reports/industry/edit")).toBe(false);
    expect(normalizeAuthoredPath("/lounge/notices/abc-123/edit")).toBe("/lounge/notices");
    expect(isFrontendPath("/lounge/notices/abc-123/edit")).toBe(true);
    expect(isAuthoredEditorPath("/lounge/notices/abc-123/edit")).toBe(true);
  });

  it("treats list and detail routes as authored frontend paths", () => {
    expect(isFrontendPath("/reports")).toBe(true);
    expect(isFrontendPath("/reports/abc-123")).toBe(true);
    expect(isFrontendPath("/lounge/interviews")).toBe(true);
    expect(isFrontendPath("/lounge/interviews/abc-123")).toBe(true);
    expect(isFrontendPath("/lounge/notices")).toBe(true);
    expect(isFrontendPath("/lounge/notices/abc-123")).toBe(true);
  });

  it("classifies all authored detail themes without capturing editors or reserved routes", () => {
    expect(authoredDetailContext("/lounge/case-study/case-1")).toMatchObject({ basePath: "/lounge/case-study", requiredRole: "MEMBER" });
    expect(authoredDetailContext("/lounge/notices/notice-1")).toMatchObject({ basePath: "/lounge/notices", requiredRole: "MEMBER", label: "공지" });
    expect(authoredDetailContext("/lounge/teams/quant/post-1")).toMatchObject({ basePath: "/reports", requiredRole: "MEMBER" });
    expect(authoredDetailContext("/reports/report-1")).toEqual({ basePath: "/reports" });
    for (const path of ["/lounge/case-study/new", "/lounge/notices/new", "/lounge/teams/quant/new", "/reports/new", "/reports/recruiting"]) {
      expect(authoredDetailContext(path)).toBeNull();
    }
    expect(isFrontendPath("/lounge/case-study/new")).toBe(true);
    expect(isFrontendPath("/lounge/teams/quant/post-1")).toBe(true);
  });
});

describe("safeReportReturnTo", () => {
  it("falls back to the authored list for missing or malicious input", () => {
    const unsafe = [
      undefined, null, "", "/", "reports", "/reports/abc-123", "/reports/abc-123?team=Quant",
      "/reports/industry", "/reports/new", "/lounge/interviews", "https://evil.example/reports",
      "//evil.example/reports", "/\\evil.example/reports", "/reports\\..\\secret",
      "/reports?q=back\\slash", "/reports?q=%5Cencoded", "javascript:alert(1)", " /reports?q=x", "/reports?page=999999",
    ];
    for (const value of unsafe) expect(safeReportReturnTo(value)).toBe("/reports");
  });

  it("retains whitelisted list query and page context", () => {
    const returned = safeReportReturnTo("/reports?q=%EC%A0%84%EB%A7%9D&team=Quant&subKind=industry&category=corporate&page=3");
    expect(returned).toBe("/reports?" + new URLSearchParams({
      q: "전망", team: "Quant", subKind: "industry", category: "corporate", page: "3",
    }).toString());
    expect(safeReportReturnTo("/reports?page=1")).toBe("/reports?page=1");
  });

  it("drops unknown parameters, duplicate values and out-of-range pages", () => {
    expect(safeReportReturnTo("/reports?q=alpha&evil=1&page=2&team=Quant&team=IBD")).toBe("/reports?q=alpha&team=Quant&page=2");
    expect(safeReportReturnTo("/reports?page=0")).toBe("/reports");
    expect(safeReportReturnTo("/reports?page=1000")).toBe("/reports");
  });

  it("bounds long query values", () => {
    expect(safeReportReturnTo("/reports?q=" + "a".repeat(150))).toBe("/reports?q=" + "a".repeat(120));
  });
});

describe("safeReturnTo", () => {
  it("retains safe same-origin paths and rejects redirect loops or malformed targets", () => {
    expect(safeReturnTo("/lounge/notices?q=%EA%B3%B5%EC%A7%80")).toBe("/lounge/notices?q=%EA%B3%B5%EC%A7%80");
    for (const value of ["//evil.example", "https://evil.example", "/\\evil", "/%5Cevil", "/%0A", "/login", "/member/edit", "/member/edit?setup=1"]) {
      expect(safeReturnTo(value)).toBe("/member");
    }
  });
});
