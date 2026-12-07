export function normalizeDepartment(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const department = value.trim();
  if (department.length > 120 || /[\u0000-\u001f\u007f<>]/.test(department) || (department && !/[가-힣A-Za-z]/.test(department))) return undefined;
  return department || null;
}

export function validStudentYear(value: unknown, currentYear = koreanCurrentYear()): value is number | null | undefined {
  return value === undefined || value === null || (typeof value === "number" && Number.isInteger(value) && value >= 1950 && value <= currentYear);
}

export function koreanCurrentYear(): number {
  return Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()));
}

export function parseLegacyDepartment(value: unknown): { department: string | null; studentYear: number | null } {
  if (typeof value !== "string") return { department: null, studentYear: null };
  const match = value.trim().match(/^(.+?)\s+(\d{2}|\d{4})학번$/);
  if (!match) return { department: value || null, studentYear: null };
  const raw = Number(match[2]);
  const studentYear = match[2].length === 2 ? (raw >= 50 ? 1900 + raw : 2000 + raw) : raw;
  if (studentYear < 1950 || studentYear > koreanCurrentYear()) return { department: value || null, studentYear: null };
  return { department: match[1].trim() || null, studentYear };
}
