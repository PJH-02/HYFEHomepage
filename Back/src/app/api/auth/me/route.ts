import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { query, transaction } from "@/lib/db/postgres";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { normalizeEmail } from "@/lib/integration/repository";
import { hasRoleAtLeast } from "@/lib/authorization/roles";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: true, user: null });
  const rows = await query<{cohort:number|null;team:string|null;email:string|null}>("SELECT cohort,team,email FROM users WHERE id=$1 AND deleted_at IS NULL", [user.id]);
  const pending = hasRoleAtLeast(user.role,"ADMIN") ? await query<{count:number}>("SELECT count(*)::int AS count FROM users WHERE role='PENDING_USER' AND rejected_at IS NULL AND deleted_at IS NULL") : [];
  return NextResponse.json({ ok: true, user: { ...user, cohort: rows[0]?.cohort ?? null, team: rows[0]?.team ?? null, emailRegistered: Boolean(rows[0]?.email), ...(hasRoleAtLeast(user.role,"ADMIN") ? { pendingApprovalCount: pending[0]?.count ?? 0 } : {}) } });
}

export async function PATCH(request: Request) {
  const csrf = rejectCrossOriginMutation(request); if (csrf) return csrf;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  try {
    const body = await request.json(), email = normalizeEmail(body?.email);
    if (!email) return NextResponse.json({ ok: false, message: "이메일 주소를 확인해 주세요." }, { status: 400 });
    await transaction(async client => {
      const now = new Date().toISOString();
      await client.query("UPDATE users SET email=$2,updated_at=$3 WHERE id=$1 AND deleted_at IS NULL", [user.id,email,now]);
      await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'PROFILE_UPDATED','user',$1,'{\"field\":\"email\"}'::jsonb,$2)", [user.id,now]);
    });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ ok: false, message: "이메일을 저장하지 못했습니다. 이미 등록된 주소인지 확인해 주세요." }, { status: 400 }); }
}
