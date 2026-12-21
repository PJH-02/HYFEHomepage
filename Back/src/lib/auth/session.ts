import { cache } from "react";
import { cookies } from "next/headers";
import type { StoredRole } from "@/lib/authorization/roles";
import { hasRoleAtLeast, type Role } from "@/lib/authorization/roles";
import { sessionTokenVersion, verifySessionToken } from "@/lib/auth/session-token";
import { query } from "@/lib/db/postgres";

export const COOKIE_NAME = process.env.COOKIE_NAME ?? "hyfe_demo_session";

export type SessionUser = {
  id: string;
  loginId: string;
  name: string;
  role: StoredRole;
  cohort: number | null;
  team: string | null;
  needsProfileSetup?: boolean;
  /** 본인 Member 프로필에 정보공개 동의가 기록돼 있는지. 동의하지 않은 회원은 다른 학회원 명단·학회원 공개 자료를 볼 수 없다. */
  publicConsent?: boolean;
};

type SessionRow = {
  id: string;
  login_id: string;
  name: string;
  role: StoredRole;
  session_version: number | string;
  cohort: number | string | null;
  team: string | null;
  profile_completed_at: string | null;
  deleted_at: string | null;
  public_consent: boolean | null;
};

/**
 * React cache scopes this to a single RSC request render. It is deliberately a
 * no-op outside a request (API/test contexts), so a later request always reads
 * the current role/session_version and observes revocation immediately.
 */
const loadSessionUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  const userId = token ? verifySessionToken(token) : null;
  if (!token || !userId) return null;

  const rows = await query<SessionRow>(
    "SELECT id,login_id,name,role,session_version,cohort,team,profile_completed_at,deleted_at,EXISTS(SELECT 1 FROM member_profiles p WHERE p.user_id=users.id AND p.deleted_at IS NULL AND p.public_consent_at IS NOT NULL) AS public_consent FROM users WHERE id=$1 AND deleted_at IS NULL LIMIT 1",
    [userId],
  );
  const row = rows[0];
  if (!row || row.deleted_at != null) return null;

  const tokenVersion = sessionTokenVersion(token);
  if (tokenVersion === null || tokenVersion !== Number(row.session_version)) return null;

  return {
    id: row.id,
    loginId: row.login_id,
    name: row.name,
    role: row.role,
    cohort: row.cohort == null ? null : Number(row.cohort),
    team: row.team,
    needsProfileSetup: (row.role === "MEMBER" || row.role === "INTERVIEW_REVIEWER") && row.profile_completed_at == null,
    publicConsent: row.public_consent === true,
  };
});

export async function getSessionUser(): Promise<SessionUser | null> {
  return loadSessionUser();
}

export async function requireRole(requiredRole: Role): Promise<SessionUser> {
  const user = await getSessionUser();
  const role = user?.role ?? "VISITOR";
  if (role === "VISITOR") throw new Error("회원 전용 페이지입니다. 로그인 후 이용해 주세요.");
  if (role === "PENDING_USER") throw new Error("관리자 승인 후 이용 가능합니다.");
  if (!hasRoleAtLeast(role, requiredRole)) throw new Error("접근 권한이 없습니다.");
  return user!;
}
