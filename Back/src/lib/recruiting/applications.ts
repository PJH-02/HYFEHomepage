// 홈페이지 지원서 접수: 입력값 · PDF 검사 (사용자 요청 2026-12-11)
export const APPLICATION_TEAMS = ["DERIVATIVES", "QUANT", "IBD", "RESEARCH"] as const;
export type ApplicationTeam = (typeof APPLICATION_TEAMS)[number];
export const APPLICATION_TEAM_LABELS: Record<ApplicationTeam, string> = { DERIVATIVES: "파생상품", QUANT: "퀀트", IBD: "IBD", RESEARCH: "리서치" };
/** Vercel 함수 요청 본문 한도(4.5MB) 안에서 받는다 */
export const APPLICATION_MAX_BYTES = 4 * 1024 * 1024;

export const MILITARY_LABELS = { DONE: "군필", NOT_DONE: "미필", NA: "해당 없음" } as const;
export const GENDER_LABELS = { M: "남", F: "여" } as const;
/** 사진은 브라우저에서 줄여 보내고, 서버가 다시 JPEG로 만든다 */
export const APPLICATION_PHOTO_MAX_BYTES = 600 * 1024;

export type ApplicationFields = {
  name: string; email: string; phone: string; department: string; studentYear: number; team: ApplicationTeam;
  birthDate: string; gender: keyof typeof GENDER_LABELS; grade: number; studentNo: string; doubleMajor: string | null;
  highSchool: string; military: keyof typeof MILITARY_LABELS; careerGoal: string; graduationExpected: string;
};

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
  if (department.length < 2 || department.length > 60 || /[<>]/.test(department)) return { ok: false, message: "주 전공을 확인해 주세요." };
  // 학번: 2024XXXXXX 같은 전체 학번(앞 4자리 = 입학 연도)
  const studentNo = text(form.get("studentNo")).replace(/\s/g, "") || studentYearRaw;
  const studentYear = Number(studentNo.slice(0, 4));
  const thisYear = new Date().getFullYear();
  if (!/^\d{8,10}$/.test(studentNo) || studentYear < 1990 || studentYear > thisYear + 1) return { ok: false, message: "학번을 확인해 주세요. (예: 2024012345)" };
  const grade = Number(text(form.get("grade")));
  if (!Number.isInteger(grade) || grade < 1 || grade > 5) return { ok: false, message: "학년을 선택해 주세요." };
  const birthDate = text(form.get("birthDate"));
  const birth = new Date(`${birthDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !Number.isFinite(birth.getTime()) || birth.getUTCFullYear() < thisYear - 60 || birth.getUTCFullYear() > thisYear - 14) return { ok: false, message: "생년월일을 확인해 주세요." };
  const gender = text(form.get("gender")).toUpperCase();
  if (!(gender in GENDER_LABELS)) return { ok: false, message: "성별을 선택해 주세요." };
  const doubleMajorRaw = text(form.get("doubleMajor"));
  const doubleMajor = doubleMajorRaw ? doubleMajorRaw : null;
  if (doubleMajor && (doubleMajor.length > 60 || /[<>]/.test(doubleMajor))) return { ok: false, message: "부(복수)전공을 확인해 주세요." };
  const highSchool = text(form.get("highSchool"));
  if (highSchool.length < 2 || highSchool.length > 60 || /[<>]/.test(highSchool)) return { ok: false, message: "졸업 고등학교를 확인해 주세요." };
  const military = text(form.get("military")).toUpperCase();
  if (!(military in MILITARY_LABELS)) return { ok: false, message: "군필 여부를 선택해 주세요." };
  const careerGoal = text(form.get("careerGoal"));
  if (careerGoal.length < 2 || careerGoal.length > 80 || /[<>]/.test(careerGoal)) return { ok: false, message: "향후 희망 직군을 적어 주세요." };
  const graduationExpected = text(form.get("graduationExpected"));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(graduationExpected) || Number(graduationExpected.slice(0, 4)) < thisYear - 1 || Number(graduationExpected.slice(0, 4)) > thisYear + 10) return { ok: false, message: "졸업 예정 연월을 확인해 주세요." };
  if (!(APPLICATION_TEAMS as readonly string[]).includes(team)) return { ok: false, message: "지원 팀을 선택해 주세요." };
  if (consent !== "true" && consent !== "on") return { ok: false, message: "개인정보 수집 · 이용에 동의해야 지원할 수 있습니다." };
  const digits = phone.replace(/-/g, "");
  const formattedPhone = digits.length === 11 ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}` : `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return { ok: true, value: { name, email, phone: formattedPhone, department, studentYear, team: team as ApplicationTeam, birthDate, gender: gender as ApplicationFields["gender"], grade, studentNo, doubleMajor, highSchool, military: military as ApplicationFields["military"], careerGoal, graduationExpected } };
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

/** 증명사진: JPEG · PNG · WEBP 서명 확인 (서버가 다시 JPEG로 저장) */
export function validateApplicationPhoto(file: FormDataEntryValue | null, bytes?: Uint8Array): { ok: true } | { ok: false; message: string } {
  if (!file || typeof file === "string" || file.size <= 0) return { ok: false, message: "사진을 첨부해 주세요." };
  if (file.size > APPLICATION_PHOTO_MAX_BYTES) return { ok: false, message: "사진 파일이 너무 큽니다." };
  if (bytes) {
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const webp = new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP";
    if (!jpg && !png && !webp) return { ok: false, message: "사진은 JPG · PNG 파일만 올릴 수 있습니다." };
  }
  return { ok: true };
}
