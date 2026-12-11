import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { transaction } from "@/lib/db/postgres";

// 지원서 삭제(숨김): 관리자만. 파일은 남기고 deleted_at만 채운다.
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  if (actor.role !== "ADMIN") return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  const { id } = await params;
  const now = new Date().toISOString();
  try {
    await transaction(async (client) => {
      const changed = await client.query("UPDATE recruitment_applications SET deleted_at=$2 WHERE id=$1 AND deleted_at IS NULL RETURNING id", [id, now]);
      if (!changed.rows.length) throw new Error("not found");
      await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'APPLICATION_DELETED','application',$2,'{}'::jsonb,$3)", [actor.id, id, now]);
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const missing = (error as Error).message === "not found";
    return NextResponse.json({ ok: false, message: missing ? "지원서를 찾을 수 없습니다." : "지원서를 삭제하지 못했습니다." }, { status: missing ? 404 : 400 });
  }
}
