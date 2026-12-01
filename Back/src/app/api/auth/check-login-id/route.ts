import { NextResponse } from "next/server";
import { query } from "@/lib/db/postgres";
import { consumeRateLimit, validNewLoginId } from "@/lib/integration/repository";

export async function GET(request: Request) {
  const loginId = new URL(request.url).searchParams.get("loginId") ?? "";
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!await consumeRateLimit(`check-id:${ip}`, 30)) return NextResponse.json({ ok: false, message: "요청이 너무 많습니다." }, { status: 429 });
  if (!validNewLoginId(loginId)) return NextResponse.json({ ok: false, message: "아이디 형식이 올바르지 않습니다." }, { status: 400 });
  const rows = await query<{ exists: boolean }>("SELECT EXISTS(SELECT 1 FROM users WHERE lower(login_id)=lower($1) AND deleted_at IS NULL) AS exists", [loginId]);
  return NextResponse.json({ ok: true, available: !rows[0]?.exists });
}
