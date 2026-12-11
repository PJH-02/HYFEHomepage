import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/auth/session";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { createSessionToken } from "@/lib/auth/session-token";
import { verifyLogin } from "@/lib/db/user-repository";
import { query } from "@/lib/db/postgres";

type LoginBody = { loginId?: unknown; password?: unknown; keepMe?: unknown; keep?: unknown; next?: unknown };

/** 로그인 뒤 이동할 같은 사이트 안 경로만 허용 */
function safeNext(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !/^\/(?!\/)[^\s\\]*$/.test(value) || value.startsWith("/login") || value.startsWith("/api/")) return fallback;
  return value;
}

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  // 폼 제출(페이지 이동) 방식: 휴대폰 앱 안 브라우저 등은 fetch로 받은 쿠키가 바로 다음 이동에 반영되지 않아
  // '로그인된 것처럼 로딩 → 로그아웃 상태로 홈'이 되던 문제 → 쿠키를 심는 응답 자체가 페이지 이동(303)이 되게 함
  const formMode = /application\/x-www-form-urlencoded|multipart\/form-data/i.test(request.headers.get("content-type") ?? "");
  let body: LoginBody;
  try {
    if (formMode) {
      const form = await request.formData();
      body = { loginId: form.get("loginId"), password: form.get("password"), keep: form.get("keep") === "1", next: form.get("next") };
    } else {
      body = await request.json();
    }
  } catch { return NextResponse.json({ ok: false, message: "로그인 정보를 확인해 주세요." }, { status: 400 }); }
  const back = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}${typeof body?.next === "string" ? `&next=${encodeURIComponent(safeNext(body.next, "/"))}` : ""}`, request.url), 303);
  if (!body || typeof body !== "object" || typeof body.loginId !== "string" || !body.loginId.length || body.loginId.length > 128 || typeof body.password !== "string" || !body.password.length || body.password.length > 128 || (body.keep !== undefined && typeof body.keep !== "boolean") || (body.keepMe !== undefined && typeof body.keepMe !== "boolean")) {
    return formMode ? back("invalid") : NextResponse.json({ ok: false, message: "로그인 정보를 확인해 주세요." }, { status: 400 });
  }
  const user = await verifyLogin(body.loginId, body.password);
  if (!user) return formMode ? back("credentials") : NextResponse.json({ ok: false, message: "아이디 또는 비밀번호가 올바르지 않습니다." }, { status: 401 });
  const keep = Boolean(body.keepMe || body.keep);
  const ttl = keep ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
  const versions=await query<{session_version:number;profile_completed_at:string|null}>("SELECT session_version,profile_completed_at FROM users WHERE id=$1",[user.id]);
  const sessionVersion=Number(versions[0]?.session_version ?? 0);
  const token = createSessionToken(user.id,Date.now()+ttl*1000,sessionVersion);
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    ...(keep ? { maxAge: ttl } : {}),
  };
  const needsProfileSetup=(user.role==="MEMBER"||user.role==="INTERVIEW_REVIEWER")&&versions[0]?.profile_completed_at==null;
  if (formMode) {
    const next = safeNext(body.next, "/");
    const target = user.role === "PENDING_USER" ? "/login?status=pending" : user.role === "ADMIN" ? (next === "/" ? "/admin" : next) : needsProfileSetup ? `/member/edit?setup=1&next=${encodeURIComponent(next)}` : next;
    const response = NextResponse.redirect(new URL(target, request.url), 303);
    response.cookies.set(COOKIE_NAME, token, cookieOptions);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, cookieOptions);
  const redirectTo=user.role==="ADMIN"?"/admin":needsProfileSetup?"/member/edit?setup=1":undefined;
  return NextResponse.json({ ok: true, user: { id: user.id, loginId: user.loginId, name: user.name, role: user.role, needsProfileSetup }, ...(redirectTo?{redirectTo}:{}) });
}
