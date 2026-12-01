import { describe, expect, it } from "vitest";
import { isFrontendPath, normalizeAuthoredPath, safeReportReturnTo } from "@/lib/navigation/frontend-paths";

describe("authored route normalization", () => {
  it("maps report and interview detail routes onto their authored list path", () => {
    expect(normalizeAuthoredPath("/reports/abc-123")).toBe("/reports");
    expect(normalizeAuthoredPath("/reports/abc-123/")).toBe("/reports");
    expect(normalizeAuthoredPath("/lounge/interviews/abc-123")).toBe("/lounge/interviews");
    expect(normalizeAuthoredPath("/lounge/interviews/abc-123/")).toBe("/lounge/interviews");
  });

  it("keeps reserved legacy and edit routes out of the authored frontend", () => {
    for (const path of ["/reports/new", "/reports/industry", "/reports/session", "/reports/recruiting", "/lounge/interviews/new"]) {
      expect(normalizeAuthoredPath(path)).toBe(path);
      expect(isFrontendPath(path)).toBe(false);
    }
    expect(normalizeAuthoredPath("/reports/abc-123/edit")).toBe("/reports/abc-123/edit");
    expect(normalizeAuthoredPath("/lounge/interviews/abc-123/edit")).toBe("/lounge/interviews/abc-123/edit");
    expect(isFrontendPath("/reports/abc-123/edit")).toBe(false);
    expect(isFrontendPath("/lounge/interviews/abc-123/edit")).toBe(false);
  });

  it("treats list and detail routes as authored frontend paths", () => {
    expect(isFrontendPath("/reports")).toBe(true);
    expect(isFrontendPath("/reports/abc-123")).toBe(true);
    expect(isFrontendPath("/lounge/interviews")).toBe(true);
    expect(isFrontendPath("/lounge/interviews/abc-123")).toBe(true);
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
