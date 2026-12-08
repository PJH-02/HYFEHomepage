import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { SiteChrome } from "@/components/layout/SiteChrome";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast, type Role } from "@/lib/authorization/roles";
import { authoredDetailContext, isFrontendPath, normalizeAuthoredPath } from "@/lib/navigation/frontend-paths";

// 배포마다 디자인 CSS 주소를 바꿔, 브라우저가 예전 CSS(stale-while-revalidate 최대 1일)를 쓰지 않게 함
const DESIGN_CSS_VERSION = process.env.VERCEL_GIT_COMMIT_SHA ? `?v=${process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 8)}` : "";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const rawPathname = requestHeaders.get("x-hyfe-pathname") ?? "/";
  const pathname = normalizeAuthoredPath(rawPathname);
  const detailContext = authoredDetailContext(rawPathname);
  const titles: Record<string, string> = {
    "/": "HYFE 한양금융공학회",
    "/about": "About", "/history": "History", "/curriculum": "Curriculum", "/alumni": "Alumni",
    "/member": "Member", "/reports": "Reports", "/recruiting": "Recruiting", "/login": "Login",
    "/signup": "Join", "/find-id": "Find ID", "/find-password": "Find Password", "/reset-password": "Reset Password",
    "/member/edit": "My Profile", "/lounge": "Schedule", "/lounge/schedule": "Schedule",
    "/lounge/interviews": "Interviews", "/lounge/case-study": "Case Study", "/lounge/notices": "공지", "/admin": "Admin", "/admin/profiles": "Member Profiles",
  };
  return {
    title: (detailContext?.label === "공지" ? "공지" : titles[pathname] ?? "HYFE 한양금융공학회") + (pathname === "/" ? "" : " | HYFE 한양금융공학회"),
    description: "한양대학교 금융공학회 HYFE 공식 홈페이지입니다.",
    ...(pathname === "/lounge/notices" || detailContext?.label === "공지" ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const requestHeaders = await headers();
  const rawPathname = requestHeaders.get("x-hyfe-pathname") ?? "/";
  const pathname = normalizeAuthoredPath(rawPathname);
  const detailContext = authoredDetailContext(rawPathname);
  const frontend = isFrontendPath(pathname);
  const user = await getSessionUser();
  const requiredRole = detailContext?.requiredRole ?? REQUIRED_ROUTE_ROLE[pathname] ?? (pathname.startsWith("/lounge/") ? "MEMBER" : undefined);
  const denied = Boolean(requiredRole && user && !hasRoleAtLeast(user.role, requiredRole));
  const routeClass = frontend ? bodyClassForPath(pathname, user?.role, denied) : "";
  return (
    <html lang="ko">
      <head>
        {user ? (
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){try{if(localStorage.getItem('hyfe_keep_session')!=='1'&&sessionStorage.getItem('hyfe_tab_session')!=='1'){document.documentElement.style.visibility='hidden';fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'}).finally(function(){var p=location.pathname;var prot=p.indexOf('/lounge')===0||p.indexOf('/member/edit')===0||p.indexOf('/admin')===0;location.replace(prot?'/':location.href);});}}catch(e){}})();`,
            }}
          />
        ) : null}
        {frontend ? <>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
          <link href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;600;700&family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
          <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
          <link href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;500;600;700&display=swap" rel="stylesheet" />
          <link rel="stylesheet" href={`/design/design-system/tokens.css${DESIGN_CSS_VERSION}`} />
          <link rel="stylesheet" href={`/design/design-system/components.css${DESIGN_CSS_VERSION}`} />
          <link rel="stylesheet" href={`/design/mockup/home.css${DESIGN_CSS_VERSION}`} />
        </> : <link rel="stylesheet" href="/legacy/app/globals.css" />}
      </head>
      <body className={frontend ? routeClass : undefined}>
        {frontend ? children : <SiteChrome>{children}</SiteChrome>}
      </body>
    </html>
  );
}


const REQUIRED_ROUTE_ROLE: Record<string, Role> = {
  "/member/edit": "MEMBER",
  "/lounge": "MEMBER",
  "/lounge/schedule": "MEMBER",
  "/lounge/case-study": "MEMBER",
  "/lounge/interviews": "MEMBER",
  "/lounge/notices": "MEMBER",
  "/admin": "ADMIN",
  "/admin/profiles": "ADMIN",
};

function bodyClassForPath(pathname: string, role?: "VISITOR" | "PENDING_USER" | "MEMBER" | "INTERVIEW_REVIEWER" | "ADMIN", denied = false): string {
  const classes = ["js"];
  if (role && hasRoleAtLeast(role, "MEMBER")) classes.push("is-member");
  if (role === "ADMIN") classes.push("is-admin");
  if (pathname !== "/") classes.push("is-route");
  if (pathname === "/about") classes.push("is-about");
  if (pathname === "/alumni") classes.push("is-alumni");
  if (pathname === "/member") classes.push("is-memberpage");
  const routeClasses: Record<string, string> = {
    "/signup": "is-signup", "/login": "is-login", "/find-id": "is-findid", "/find-password": "is-findpw",
    "/reset-password": "is-findpw", "/lounge": "is-sch", "/lounge/schedule": "is-sch", "/lounge/notices": "is-sch", "/lounge/case-study": "is-cs",
    "/lounge/interviews": "is-iv", "/reports": "is-rpt", "/admin": "is-adminpage", "/admin/profiles": "is-edit", "/member/edit": "is-edit",
    "/curriculum": "is-cur", "/history": "is-hist", "/recruiting": "is-rec",
  };
  if (!denied && routeClasses[pathname]) classes.push(routeClasses[pathname]);
  return classes.join(" ");
}
