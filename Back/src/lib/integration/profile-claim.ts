type Rows = Array<Record<string, unknown>>;
export type ProfileQuery = (sql: string, values: unknown[]) => Promise<Rows>;

/**
 * 관리자가 먼저 만들어 둔 프로필(계정 연결 없음)이 있으면, 새 프로필을 만들지 말고 그 프로필에 계정을 연결한다.
 * 같은 기수 · 같은 이름(공백 무시)인 연결 안 된 프로필이 정확히 하나일 때만 연결한다(동명이인이 둘 이상이면 건드리지 않음).
 * 12/11: 38기 정아연 — 관리자가 만든 임원 프로필이 있는데 가입 뒤 본인 프로필이 따로 생겨 Member에 두 번 뜬 일의 재발 방지.
 * 반환: 연결한 프로필 id, 연결하지 않았으면 null.
 */
export async function claimUnlinkedProfile(run: ProfileQuery, userId: string): Promise<string | null> {
  const own = await run("SELECT id FROM member_profiles WHERE user_id=$1", [userId]);
  if (own.length) return null;
  const account = (await run("SELECT name,cohort FROM users WHERE id=$1 AND deleted_at IS NULL", [userId]))[0] as { name?: string | null; cohort?: number | null } | undefined;
  if (!account?.name || account.cohort === null || account.cohort === undefined) return null;
  const matches = await run(
    "SELECT id FROM member_profiles WHERE user_id IS NULL AND deleted_at IS NULL AND cohort=$2 AND regexp_replace(name,'\\s','','g')=regexp_replace($1,'\\s','','g')",
    [account.name, account.cohort],
  );
  if (matches.length !== 1) return null;
  const id = String(matches[0].id);
  const claimed = await run("UPDATE member_profiles SET user_id=$2,updated_at=$3 WHERE id=$1 AND user_id IS NULL RETURNING id", [id, userId, new Date().toISOString()]);
  return claimed.length ? id : null;
}
