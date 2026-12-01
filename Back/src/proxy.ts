import { NextResponse, type NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/auth/session-token";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const protectedPage = /^\/(?:lounge|admin|account)(?:\/|$)/.test(pathname) ||
    /^\/member\/edit(?:\/|$)/.test(pathname) || pathname === "/reports/new" || /^\/reports\/[^/]+\/edit$/.test(pathname);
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
  matcher: ["/((?!api/|_next/|favicon.ico|robots.txt|sitemap.xml|design/|legacy/).*)"],
};
