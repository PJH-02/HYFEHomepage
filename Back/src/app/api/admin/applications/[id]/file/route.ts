import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";
import { applicationDownloadName } from "@/lib/recruiting/applications";
import { objectBodyToResponseBody, readObjectBody } from "@/lib/storage/object-storage";

// 지원서 PDF 열기: 관리자만. 열람 기록을 남긴다.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  if (actor.role !== "ADMIN") return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  const { id } = await params;
  const row = (await query<{ cohort: number; name: string; department: string; team: string; file_key: string }>("SELECT cohort,name,department,team,file_key FROM recruitment_applications WHERE id=$1 AND deleted_at IS NULL", [id]))[0];
  if (!row) return NextResponse.json({ ok: false, message: "지원서를 찾을 수 없습니다." }, { status: 404 });
  let body;
  try { body = await readObjectBody("private", row.file_key); } catch { return NextResponse.json({ ok: false, message: "지원서 파일을 찾을 수 없습니다." }, { status: 404 }); }
  await query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'APPLICATION_VIEWED','application',$2,'{}'::jsonb,$3)", [actor.id, id, new Date().toISOString()]);
  const name = applicationDownloadName(row);
  return new NextResponse(objectBodyToResponseBody(body), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="application.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
