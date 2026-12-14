import { createHash, randomUUID } from "node:crypto";
import { query, transaction } from "@/lib/db/postgres";

export const TEAM_KEYS = ["DERIVATIVES", "QUANT", "IBD", "RESEARCH"] as const;
export type TeamKey = (typeof TEAM_KEYS)[number];
// 사람의 소속 팀(회원가입 · 회원 정보)에는 예전 팀(기업금융 · 기업분석 · 데이터마이닝)까지 포함. 리포트 · 일정 · 지원서 · Case Study는 지금 4개 팀만 쓴다.
export const MEMBER_TEAM_KEYS = [...TEAM_KEYS, "CORP_FINANCE", "CORP_ANALYSIS", "DATA_MINING"] as const;
export type MemberTeamKey = (typeof MEMBER_TEAM_KEYS)[number];
export function normalizeReportSubKind(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const kinds: Record<string, string> = {
    corporate: "corporate", company: "corporate", "기업": "corporate",
    industry: "industry", "산업": "industry",
    ipo: "IPO", "m&a": "M&A",
    macro: "macro", "매크로": "macro",
    product: "product", "상품": "product",
    ap: "AP", mm: "MM", fe: "FE",
    other: "other", "기타": "other",
  };
  return kinds[value.trim().toLowerCase()] ?? null;
}
export function normalizeTeam(value: unknown): TeamKey | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toUpperCase().replace(/[ -]+/g, "_");
  const aliases: Record<string, TeamKey> = { DERIVATIVES: "DERIVATIVES", DERIVATIVE: "DERIVATIVES", "파생상품": "DERIVATIVES", QUANT: "QUANT", QUANTITATIVE: "QUANT", "퀀트": "QUANT", IBD: "IBD", "INVESTMENT_BANKING": "IBD", RESEARCH: "RESEARCH", "리서치": "RESEARCH" };
  return aliases[key] ?? null;
}
export function normalizeMemberTeam(value: unknown): MemberTeamKey | null {
  const team = normalizeTeam(value);
  if (team) return team;
  if (typeof value !== "string") return null;
  const key = value.trim().toUpperCase().replace(/[ -]+/g, "_");
  const aliases: Record<string, MemberTeamKey> = {
    CORP_FINANCE: "CORP_FINANCE", CORPORATE_FINANCE: "CORP_FINANCE", "기업금융": "CORP_FINANCE", "기업금융팀": "CORP_FINANCE",
    CORP_ANALYSIS: "CORP_ANALYSIS", CORPORATE_ANALYSIS: "CORP_ANALYSIS", "기업분석": "CORP_ANALYSIS", "기업분석팀": "CORP_ANALYSIS",
    DATA_MINING: "DATA_MINING", DATAMINING: "DATA_MINING", "데이터마이닝": "DATA_MINING", "데이터마이닝팀": "DATA_MINING",
  };
  return aliases[key] ?? null;
}
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
export function validNewLoginId(value: unknown): value is string { return typeof value === "string" && /^[A-Za-z0-9]{4,16}$/.test(value); }
export type CareerRow={org:string;type:"intern"|"full"};
export function normalizeCareers(value:unknown):CareerRow[]|null {
 if(!Array.isArray(value)||value.length>20)return null;const rows:CareerRow[]=[];
 for(const item of value){if(!item||typeof item!=="object"||Array.isArray(item))return null;const row=item as Record<string,unknown>;if(typeof row.org!=="string"||row.org.trim().length>240||!(row.type==="intern"||row.type==="full"))return null;rows.push({org:row.org.trim(),type:row.type});}
 return rows;
}
export function isISOCalendarDate(value:unknown):value is string {if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(`${value}T00:00:00Z`);return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;}
export function signupFieldErrors(input: Record<string, unknown>, currentCohort: number): Record<string, string> {
  const errors: Record<string, string> = {};
  if (typeof input.name !== "string" || input.name.trim().length < 2 || input.name.trim().length > 20) errors.name = "이름은 2~20자로 입력하세요.";
  if (!validNewLoginId(input.loginId)) errors.loginId = "아이디는 영문 · 숫자 4~16자로 입력하세요.";
  if (typeof input.password !== "string" || input.password.length < 8 || input.password.length > 128 || !/[A-Za-z]/.test(input.password) || !/[0-9]/.test(input.password)) errors.password = "비밀번호는 영문과 숫자를 포함해 8~128자로 입력하세요.";
  if (typeof input.passwordConfirm !== "string" || input.passwordConfirm.length > 128) errors.passwordConfirm = "비밀번호 확인을 다시 입력하세요.";
  else if (input.password !== input.passwordConfirm) errors.passwordConfirm = "비밀번호가 서로 다릅니다.";
  if (!normalizeMemberTeam(input.team)) errors.team = "팀을 선택하세요.";
  if (!Number.isInteger(input.cohort) || Number(input.cohort) < 0 || Number(input.cohort) > currentCohort) errors.cohort = "입회 기수를 선택하세요.";
  if (!normalizeEmail(input.email)) errors.email = "이메일 주소를 확인하세요.";
  if (input.privacyConsent !== true) errors.privacyConsent = "개인정보 수집 · 이용에 동의해야 합니다.";
  if (input.publicConsent !== undefined && typeof input.publicConsent !== "boolean") errors.publicConsent = "공개 프로필 동의 값이 올바르지 않습니다.";
  return errors;
}
export function validateIntegrationSignup(input: Record<string, unknown>, currentCohort: number): string[] {
  return Object.values(signupFieldErrors(input, currentCohort));
}
export async function consumeRateLimit(key: string, limit: number, windowMs = 60_000): Promise<boolean> {
  const bucket = createHash("sha256").update(key).digest("hex");
  const start = Math.floor(Date.now() / windowMs) * windowMs;
  const rows = await query<{ count: number }>("INSERT INTO request_rate_limits(bucket,window_start,count) VALUES($1,$2,1) ON CONFLICT(bucket,window_start) DO UPDATE SET count=request_rate_limits.count+1 RETURNING count", [bucket, start]);
  return Number(rows[0]?.count ?? limit + 1) <= limit;
}
export async function currentCohort(): Promise<number> {
  const rows = await query<{ value: { cohort?: number } }>("SELECT value FROM site_settings WHERE key='recruiting'");
  return Number(rows[0]?.value?.cohort ?? 39);
}
export async function createApplicant(input: { name: string; loginId: string; passwordHash: string; email: string; cohort: number; team: MemberTeamKey; publicConsent?: boolean }): Promise<{ id: string }> {
  const id = randomUUID(); const now = new Date().toISOString(); const name = input.name.trim();
  await transaction(async (client) => {
    const result = await client.query<{ id: string }>("INSERT INTO users(id,login_id,password_hash,name,role,email,cohort,team,privacy_consent_at,signup_public_consent_at,created_at,updated_at) VALUES($1,$2,$3,$4,'PENDING_USER',$5,$6,$7,$8,$9,$8,$8) RETURNING id", [id,input.loginId,input.passwordHash,name,input.email,input.cohort,input.team,now,input.publicConsent === true ? now : null]);
    if (result.rows[0]?.id !== id) throw new Error("signup persistence was not confirmed");
  });
  return { id };
}
