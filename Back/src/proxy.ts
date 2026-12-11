import { NextResponse, type NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/auth/session-token";

const REMOVED_INTERVIEW_PATH = /^\/(?:api\/)?(?:lounge|member)\/interviews(?:\/|$)/;

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  // 면접 후기는 학회 밖 유출 우려로 운영 종료(12/08 선규): 페이지는 Lounge로, API는 404. 남은 코드·DB 정리는 Back에서
  if (REMOVED_INTERVIEW_PATH.test(pathname)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ ok: false, message: "면접 후기 기능은 운영하지 않습니다." }, { status: 404 });
    return NextResponse.redirect(new URL("/lounge/schedule", request.url));
  }
  const protectedPage = /^\/(?:lounge|admin|account)(?:\/|$)/.test(pathname) ||
    /^\/member\/edit(?:\/|$)/.test(pathname) || pathname === "/reports/new" || pathname === "/reports/team/new" || /^\/reports\/[^/]+\/edit$/.test(pathname);
  if (protectedPage) {
    const token = request.cookies.get(process.env.COOKIE_NAME ?? "hyfe_demo_session")?.value;
    let valid = false;
    try { valid = Boolean(token && verifySessionToken(token)); } catch { valid = false; }
    if (!valid) {
      const login = new URL("/login", request.url);
      login.searchParams.set("next", pathname + request.nextUrl.search);
      login.searchParams.set("gate", "1");
      return NextResponse.redirect(login);
    }
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-hyfe-pathname", pathname);
  requestHeaders.set("x-hyfe-search", request.nextUrl.searchParams.toString());
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/((?!api/|_next/|favicon.ico|robots.txt|sitemap.xml|design/|legacy/).*)",
    "/api/lounge/interviews/:path*",
    "/api/member/interviews/:path*",
  ],
};
