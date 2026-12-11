import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";
import { objectBodyToResponseBody, readObjectBody } from "@/lib/storage/object-storage";

// 지원서 사진: 관리자만
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  if (actor.role !== "ADMIN") return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  const { id } = await params;
  const row = (await query<{ photo_key: string | null }>("SELECT photo_key FROM recruitment_applications WHERE id=$1 AND deleted_at IS NULL", [id]))[0];
  if (!row?.photo_key) return NextResponse.json({ ok: false, message: "사진이 없습니다." }, { status: 404 });
  try {
    const body = await readObjectBody("private", row.photo_key);
    return new NextResponse(objectBodyToResponseBody(body), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return NextResponse.json({ ok: false, message: "사진을 찾을 수 없습니다." }, { status: 404 });
  }
}
