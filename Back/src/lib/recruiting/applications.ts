// 홈페이지 지원서 접수: 입력값 · PDF 검사 (사용자 요청 2026-12-11)
export const APPLICATION_TEAMS = ["DERIVATIVES", "QUANT", "IBD", "RESEARCH"] as const;
export type ApplicationTeam = (typeof APPLICATION_TEAMS)[number];
export const APPLICATION_TEAM_LABELS: Record<ApplicationTeam, string> = { DERIVATIVES: "파생상품", QUANT: "퀀트", IBD: "IBD", RESEARCH: "리서치" };
/** Vercel 함수 요청 본문 한도(4.5MB) 안에서 받는다 */
export const APPLICATION_MAX_BYTES = 4 * 1024 * 1024;

export type ApplicationFields = { name: string; email: string; phone: string; department: string; studentYear: number; team: ApplicationTeam };

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "");

export function validateApplicationFields(form: FormData): { ok: true; value: ApplicationFields } | { ok: false; message: string } {
  const name = text(form.get("name"));
  const email = text(form.get("email")).toLowerCase();
  const phone = text(form.get("phone")).replace(/[^\d-]/g, "");
  const department = text(form.get("department"));
  const studentYearRaw = text(form.get("studentYear"));
  const team = text(form.get("team")).toUpperCase();
  const consent = text(form.get("privacyConsent"));
  if (name.length < 2 || name.length > 40 || /[<>]/.test(name)) return { ok: false, message: "이름을 확인해 주세요." };
  if (email.length > 120 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return { ok: false, message: "이메일 주소를 확인해 주세요." };
  if (!/^01\d-?\d{3,4}-?\d{4}$/.test(phone)) return { ok: false, message: "휴대폰 번호를 확인해 주세요. (예: 010-1234-5678)" };
  if (department.length < 2 || department.length > 60 || /[<>]/.test(department)) return { ok: false, message: "학과를 확인해 주세요." };
  const yy = Number(studentYearRaw);
  const studentYear = /^\d{2}$/.test(studentYearRaw) ? 2000 + yy : /^\d{4}$/.test(studentYearRaw) ? yy : NaN;
  const thisYear = new Date().getFullYear();
  if (!Number.isInteger(studentYear) || studentYear < 2000 || studentYear > thisYear + 1) return { ok: false, message: "학번(입학 연도)을 확인해 주세요. (예: 25)" };
  if (!(APPLICATION_TEAMS as readonly string[]).includes(team)) return { ok: false, message: "지원 팀을 선택해 주세요." };
  if (consent !== "true" && consent !== "on") return { ok: false, message: "개인정보 수집 · 이용에 동의해야 지원할 수 있습니다." };
  const digits = phone.replace(/-/g, "");
  const formattedPhone = digits.length === 11 ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}` : `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return { ok: true, value: { name, email, phone: formattedPhone, department, studentYear, team: team as ApplicationTeam } };
}

/** PDF만 받는다: 확장자 · 크기 · 파일 앞부분 서명(%PDF-) 모두 확인 */
export function validateApplicationPdf(file: FormDataEntryValue | null, bytes?: Uint8Array): { ok: true } | { ok: false; message: string } {
  if (!file || typeof file === "string") return { ok: false, message: "지원서 PDF 파일을 첨부해 주세요." };
  if (!/\.pdf$/i.test(file.name)) return { ok: false, message: "지원서는 PDF 파일만 올릴 수 있습니다." };
  if (file.type && file.type !== "application/pdf") return { ok: false, message: "지원서는 PDF 파일만 올릴 수 있습니다." };
  if (file.size <= 0) return { ok: false, message: "빈 파일입니다." };
  if (file.size > APPLICATION_MAX_BYTES) return { ok: false, message: "PDF 파일은 4MB 이하만 올릴 수 있습니다." };
  if (bytes) {
    const head = new TextDecoder().decode(bytes.subarray(0, 5));
    if (head !== "%PDF-") return { ok: false, message: "PDF 파일이 아니거나 손상된 파일입니다." };
  }
  return { ok: true };
}

export function applicationDownloadName(row: { cohort: number; name: string; department: string; team: string }): string {
  const team = APPLICATION_TEAM_LABELS[row.team as ApplicationTeam] ?? row.team;
  return `${row.cohort}기_${team}_${row.department}_${row.name}.pdf`.replace(/[\\/:*?"<>|\s]+/g, "_");
}
