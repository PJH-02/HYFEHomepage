import { describe, expect, it } from "vitest";
import { normalizeDepartment, parseLegacyDepartment, validStudentYear } from "@/lib/integration/profile-fields";

describe("profile department and student year fields", () => {
  it("accepts free form departments while rejecting markup, controls, and meaningless punctuation", () => {
    expect(normalizeDepartment("  응용수학과 금융공학전공  ")).toBe("응용수학과 금융공학전공");
    expect(normalizeDepartment("Finance and Economics")).toBe("Finance and Economics");
    expect(normalizeDepartment("<script>alert(1)</script>")).toBeUndefined();
    expect(normalizeDepartment("***")).toBeUndefined();
    expect(normalizeDepartment("x".repeat(121))).toBeUndefined();
    expect(normalizeDepartment(null)).toBeNull();
    expect(normalizeDepartment(undefined)).toBeUndefined();
  });

  it("validates nullable entry years against Korean current year", () => {
    const currentYear = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()));
    expect(validStudentYear(null)).toBe(true);
    expect(validStudentYear(1950)).toBe(true);
    expect(validStudentYear(currentYear)).toBe(true);
    expect(validStudentYear(currentYear + 1)).toBe(false);
    expect(validStudentYear("2024")).toBe(false);
  });

  it("splits only unambiguous legacy cohort suffixes and preserves all other values", () => {
    expect(parseLegacyDepartment("경영학부 24학번")).toEqual({ department: "경영학부", studentYear: 2024 });
    expect(parseLegacyDepartment("수리금융학과 1998학번")).toEqual({ department: "수리금융학과", studentYear: 1998 });
    expect(parseLegacyDepartment("응용 수학 학부 24학번")).toEqual({ department: "응용 수학 학부", studentYear: 2024 });
    expect(parseLegacyDepartment("경영학부 50학번")).toEqual({ department: "경영학부", studentYear: 1950 });
    expect(parseLegacyDepartment("학번 24")).toEqual({ department: "학번 24", studentYear: null });
  });
});
