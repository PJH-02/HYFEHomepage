import { describe, expect, it } from "vitest";
import { mapFrontendBootstrap } from "@/lib/integration/frontend-mapper";
import type { IntegrationBootstrap } from "@/lib/integration/bootstrap";

function fixture(): IntegrationBootstrap {
  return {
    sessionSafe: { id: "account-7", loginId: "same-name", name: "동명이인", role: "MEMBER", cohort: 0, team: "QUANT" },
    latestCohort: 39, profiles: [], reports: [], applications: [], interviews: [], cases: [], schedule: [], recruiting: null, history: [], alumni: [],
  };
}

describe("original renderer data contract", () => {
  it("keeps cohort zero and opaque ownership IDs without leaking storage metadata", () => {
    const input = fixture();
    input.profiles = [{ id: "profile-1", userId: "account-7", name: "동명이인", cohort: 0, team: "QUANT", isExecutive: true, careers: [{ org: "기관", type: "intern" }], photoUrl: null, photo_key: "must-not-reach-browser", email: "private@example.invalid" }];
    const output = mapFrontendBootstrap(input);
    expect(output.PEOPLE[0][0]).toMatchObject({ id: "profile-1", userId: "account-7", gen: 0, team: "Quant", photo: null });
    expect(output.EXEC[0][0].id).toBe("profile-1");
    input.reports = [{ id: "unknown", cohort: null }, { id: "zero", cohort: 0 }];
    expect(mapFrontendBootstrap(input).reports.map(row => row.gen)).toEqual([null, 0]);
    expect(JSON.stringify(output)).not.toContain("must-not-reach-browser");
    expect(JSON.stringify(output)).not.toContain("private@example.invalid");
  });

  it("separates executive service cohort from entry cohort and keeps zero distinct from null", () => {
    const input = fixture();
    input.profiles = [
      { id: "exec-39", userId: null, name: "임원", cohort: 37, executiveCohort: 39, isExecutive: true, careers: [], photoUrl: null },
      { id: "exec-zero", userId: null, name: "영기수", cohort: 37, executiveCohort: 0, isExecutive: true, careers: [], photoUrl: null },
      { id: "legacy-exec", userId: null, name: "구임원", cohort: 38, isExecutive: true, careers: [], photoUrl: null },
      { id: "plain", userId: null, name: "회원", cohort: 38, executiveCohort: 39, isExecutive: false, careers: [], photoUrl: null },
    ];
    const output = mapFrontendBootstrap(input);
    expect(output.PEOPLE[37].map((person) => person.id)).toEqual(["exec-39", "exec-zero"]);
    expect(output.EXEC[39][0]).toMatchObject({ id: "exec-39", gen: 37 });
    expect(output.EXEC[0][0]).toMatchObject({ id: "exec-zero", gen: 37 });
    expect(output.EXEC[38].map((person) => person.id)).toEqual(["legacy-exec"]);
    expect(output.EXEC[39].map((person) => person.id)).not.toContain("plain");
    expect(output.profiles.find((row) => row.id === "exec-39")?.executiveCohort).toBe(39);
    expect(output.profiles.find((row) => row.id === "exec-zero")?.executiveCohort).toBe(0);
    expect(output.profiles.find((row) => row.id === "legacy-exec")?.executiveCohort).toBe(null);
  });

  it("maps report filters, private scope and Korean calendar dates to the authored fields", () => {
    const input = fixture();
    input.reports = [{ id: "legacy-report", team: "RESEARCH", subKind: "corporate", subject: "기업", title: "제목", cohort: 39, visibility: "PRIVATE", hasPdf: true, createdAt: "2026-06-30T16:00:00.000Z" }];
    expect(mapFrontendBootstrap(input).reports[0]).toEqual({ id: "legacy-report", no: "legacy-report", team: "Research", kind: "기업", co: "기업리포트", title: "제목", gen: 39, term: "26-2", at: "2026.07.01", scope: "member", hasPdf: true });
    input.reports = [{ id: "old", team: "RESEARCH", subKind: null, subject: "운송", title: "제목", cohort: 39, visibility: "PUBLIC", hasPdf: false, createdAt: "2026-06-30T16:00:00.000Z" }, { id: "ipo", team: "IBD", subKind: "IPO", subject: null, title: "제목", cohort: 39, visibility: "PUBLIC", hasPdf: false, createdAt: "2026-06-30T16:00:00.000Z" }];
    expect(mapFrontendBootstrap(input).reports.map((r) => r.co)).toEqual(["운송", "IPO"]);
    input.reports[0].hasPdf = "true";
    expect(mapFrontendBootstrap(input).reports[0].hasPdf).toBe(false);
  });

  it("keeps approval action IDs separate from displayed login IDs and maps all three tabs", () => {
    const input = fixture();
    input.applications = ["PENDING", "APPROVED", "REJECTED"].map((status, index) => ({ id: `uuid-${index}`, loginId: `login${index}`, name: "회원", cohort: 0, team: "IBD", status, createdAt: "2026-11-30T23:00:00Z" }));
    const output = mapFrontendBootstrap(input);
    expect(output.applications.map((row) => row.s)).toEqual(["wait", "ok", "no"]);
    expect(output.applications[0]).toMatchObject({ id: "uuid-0", loginId: "login0", gen: 0, at: "12.01" });
  });

  it("joins Case Study presenters into linked schedule rows without sample data", () => {
    const input = fixture();
    input.cases = [{ id: "case-1", title: "발표", category: "주식", presenters: [{ team: "QUANT", name: "회원" }] }];
    input.schedule = [{ id: "event-1", title: "발표", sourcePostId: "case-1", startsAt: "2026-12-01T10:00:00Z", scope: "ALL" }];
    expect(mapFrontendBootstrap(input).schedule[0]).toMatchObject({ id: "event-1", d: "2026-12-01", t: "19:00", team: "cs", who: "퀀트 회원" });
    expect(mapFrontendBootstrap(fixture()).reports).toEqual([]);
  });
});
