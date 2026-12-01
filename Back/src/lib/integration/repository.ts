import { createHash, randomUUID } from "node:crypto";
import { query, transaction } from "@/lib/db/postgres";

export const TEAM_KEYS = ["DERIVATIVES", "QUANT", "IBD", "RESEARCH"] as const;
export type TeamKey = (typeof TEAM_KEYS)[number];
export function normalizeReportSubKind(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const kinds: Record<string, string> = { corporate: "corporate", company: "corporate", "기업": "corporate", industry: "industry", "산업": "industry", ipo: "IPO", "m&a": "M&A" };
  return kinds[value.trim().toLowerCase()] ?? null;
}
export function normalizeTeam(value: unknown): TeamKey | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toUpperCase().replace(/[ -]+/g, "_");
  const aliases: Record<string, TeamKey> = { DERIVATIVES: "DERIVATIVES", DERIVATIVE: "DERIVATIVES", QUANT: "QUANT", QUANTITATIVE: "QUANT", IBD: "IBD", "INVESTMENT_BANKING": "IBD", RESEARCH: "RESEARCH" };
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
export function validateIntegrationSignup(input: Record<string, unknown>, currentCohort: number): string[] {
  const errors: string[] = [];
  if (typeof input.name !== "string" || input.name.trim().length < 2 || input.name.trim().length > 20) errors.push("name must be 2-20 chars");
  if (!validNewLoginId(input.loginId)) errors.push("loginId must be 4-16 letters or numbers");
  if (typeof input.password !== "string" || input.password.length < 8 || input.password.length > 128 || !/[A-Za-z]/.test(input.password) || !/[0-9]/.test(input.password)) errors.push("password must contain a letter and number and be 8-128 chars");
  if (typeof input.passwordConfirm !== "string" || input.passwordConfirm.length > 128) errors.push("password confirmation is invalid");
  if (input.password !== input.passwordConfirm) errors.push("password confirmation does not match");
  if (!normalizeTeam(input.team)) errors.push("team is invalid");
  if (!Number.isInteger(input.cohort) || Number(input.cohort) < 0 || Number(input.cohort) > currentCohort) errors.push("cohort is invalid");
  if (!normalizeEmail(input.email)) errors.push("email is invalid");
  if (input.privacyConsent !== true) errors.push("privacy consent is required");
  return errors;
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
export async function createApplicant(input: { name: string; loginId: string; passwordHash: string; email: string; cohort: number; team: TeamKey }): Promise<void> {
  const id = randomUUID(); const now = new Date().toISOString();
  await transaction(async (client) => {
    await client.query("INSERT INTO users(id,login_id,password_hash,name,role,email,cohort,team,privacy_consent_at,created_at,updated_at) VALUES($1,$2,$3,$4,'PENDING_USER',$5,$6,$7,$8,$8,$8)", [id,input.loginId,input.passwordHash,input.name.trim(),input.email,input.cohort,input.team,now]);
  });
}
