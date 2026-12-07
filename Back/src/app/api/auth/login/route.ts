import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/auth/session";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { createSessionToken } from "@/lib/auth/session-token";
import { verifyLogin } from "@/lib/db/user-repository";
import { query } from "@/lib/db/postgres";

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  let body: { loginId?: unknown; password?: unknown; keepMe?: unknown; keep?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, message: "로그인 정보를 확인해 주세요." }, { status: 400 }); }
  if (!body || typeof body !== "object" || typeof body.loginId !== "string" || !body.loginId.length || body.loginId.length > 128 || typeof body.password !== "string" || !body.password.length || body.password.length > 128 || (body.keep !== undefined && typeof body.keep !== "boolean") || (body.keepMe !== undefined && typeof body.keepMe !== "boolean")) {
    return NextResponse.json({ ok: false, message: "로그인 정보를 확인해 주세요." }, { status: 400 });
  }
  const user = await verifyLogin(body.loginId, body.password);
  if (!user) return NextResponse.json({ ok: false, message: "아이디 또는 비밀번호가 올바르지 않습니다." }, { status: 401 });
  const jar = await cookies();
  const keep = Boolean(body.keepMe || body.keep);
  const ttl = keep ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
  const versions=await query<{session_version:number;profile_completed_at:string|null}>("SELECT session_version,profile_completed_at FROM users WHERE id=$1",[user.id]);
  const sessionVersion=Number(versions[0]?.session_version ?? 0);
  jar.set(COOKIE_NAME, createSessionToken(user.id,Date.now()+ttl*1000,sessionVersion), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    ...(keep ? { maxAge: ttl } : {}),
  });
  const needsProfileSetup=(user.role==="MEMBER"||user.role==="INTERVIEW_REVIEWER")&&versions[0]?.profile_completed_at==null;
  const redirectTo=user.role==="ADMIN"?"/admin":needsProfileSetup?"/member/edit?setup=1":undefined;
  return NextResponse.json({ ok: true, user: { id: user.id, loginId: user.loginId, name: user.name, role: user.role, needsProfileSetup }, ...(redirectTo?{redirectTo}:{}) });
}
