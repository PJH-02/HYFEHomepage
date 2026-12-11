import type { Queryable } from "@/lib/db/queryable";

type TxClient = Queryable;

/**
 * 관리자가 임원진으로 지정한 프로필에 연결된 계정은 관리자 계정이 된다(사용자 요청 2026-12-11).
 * 임원 지정을 해제해도 자동으로 강등하지 않는다: 관리자 권한 회수는 사람이 직접 판단한다.
 * 거절된 계정·삭제된 계정은 올리지 않는다.
 */
export async function promoteExecutiveAccount(client: TxClient, profileId: string, actorId: string, now: string): Promise<void> {
  const promoted = await client.query<{ id: string; previous: string }>(
    "UPDATE users u SET role='ADMIN',approved_at=COALESCE(u.approved_at,$3),approved_by=COALESCE(u.approved_by,$2),updated_at=$3 FROM member_profiles p, users before WHERE p.id=$1 AND p.is_executive=TRUE AND p.deleted_at IS NULL AND p.user_id=u.id AND before.id=u.id AND u.deleted_at IS NULL AND u.rejected_at IS NULL AND u.role<>'ADMIN' RETURNING u.id, before.role AS previous",
    [profileId, actorId, now],
  );
  for (const row of promoted.rows) {
    await client.query(
      "INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'ROLE_CHANGED','user',$2,jsonb_build_object('from',$3::text,'to','ADMIN','reason','executive'),$4)",
      [actorId, row.id, row.previous, now],
    );
  }
}
