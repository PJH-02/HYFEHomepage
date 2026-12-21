import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { SiteChrome } from "@/components/layout/SiteChrome";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast, type Role } from "@/lib/authorization/roles";
import { isConsentLocked } from "@/lib/authorization/member-content";
import { authoredDetailContext, isFrontendPath, normalizeAuthoredPath } from "@/lib/navigation/frontend-paths";

// 배포마다 디자인 CSS 주소를 바꿔, 브라우저가 예전 CSS(stale-while-revalidate 최대 1일)를 쓰지 않게 함
const DESIGN_CSS_VERSION = process.env.VERCEL_GIT_COMMIT_SHA ? `?v=${process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 8)}` : "";

const SITE_URL = "https://hyfe.co.kr";
const SHARE_DESCRIPTION = "한양금융공학회 HYFE(하이페) 공식 홈페이지 · 한양대학교 금융 학회 · 파생상품 · 퀀트 · IBD · 리서치, Since 2007";
const SITE_KEYWORDS = [
  "HYFE",
  "하이페",
  "한양금융공학회",
  "한양대학교 금융공학회",
  "한양대 금융학회",
  "금융공학",
  "파생상품",
  "퀀트",
  "IBD",
  "리서치",
];
const NOINDEX_PATHS = new Set([
  "/login",
  "/signup",
  "/find-id",
  "/find-password",
  "/reset-password",
  "/lounge/notices",
]);
const ROUTE_DESCRIPTIONS: Record<string, string> = {
  "/": SHARE_DESCRIPTION,
  "/about": "한양금융공학회 HYFE(하이페) 소개 · 2007년 설립된 한양대학교 금융공학 학회, 파생상품 · 퀀트 · IBD · 리서치 4개 팀과 활동 안내",
  "/history": "한양금융공학회 HYFE(하이페) 연혁 · 2007년 설립부터 CFA 리서치 챌린지 · 월드퀀트 IQC 등 주요 수상 및 활동 기록",
  "/curriculum": "한양금융공학회 HYFE(하이페) 커리큘럼 · 파생상품팀 · 퀀트팀 · IBD팀 · 리서치팀의 교육·실습·프로젝트 3단계 세션 안내",
  "/alumni": "한양금융공학회 HYFE(하이페) 알럼나이 · 550여 명의 현직 선배 네트워크 및 증권 · 자산운용 · IB · PE/VC 진출 현황",
  "/member": "한양금융공학회 HYFE(하이페) 학회원 소개 · 기수별 활동 학회원 및 팀 구성 안내",
  "/reports": "한양금융공학회 HYFE(하이페) 공개 리포트 · 산업·기업 리서치, 매크로, 파생상품 및 퀀트 리포트 아카이브",
  "/recruiting": "한양금융공학회 HYFE(하이페) 리쿠르팅 · 모집 일정, 지원 방법, 팀별 인터뷰 및 지원 자격 안내",
};
// 검색엔진에 '한양금융공학회 / HYFE'가 이 사이트라는 걸 알려 주는 단체 및 웹사이트 정보 (첫 화면에만)
const HOME_JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "한양금융공학회",
      alternateName: ["HYFE", "하이페", "Hanyang Financial Engineering", "한양대학교 금융공학회", "한양대 금융학회"],
      url: SITE_URL,
      logo: `${SITE_URL}/design/mockup/img/logo-navy.png`,
      description: SHARE_DESCRIPTION,
      foundingDate: "2007",
      email: "hanyanghyfe@naver.com",
      parentOrganization: { "@type": "CollegeOrUniversity", name: "한양대학교" },
      sameAs: ["https://www.instagram.com/hanyang_hyfe/", "https://cafe.naver.com/hanyangfe"],
    },
    {
      "@type": "WebSite",
      name: "HYFE 한양금융공학회",
      alternateName: ["HYFE", "하이페", "한양금융공학회", "한양대학교 금융공학회"],
      url: SITE_URL,
      inLanguage: "ko-KR",
    },
  ],
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const rawPathname = requestHeaders.get("x-hyfe-pathname") ?? "/";
  const pathname = normalizeAuthoredPath(rawPathname);
  const detailContext = authoredDetailContext(rawPathname);
  const titles: Record<string, string> = {
    "/": "HYFE(하이페) 한양금융공학회",
    "/about": "About", "/history": "History", "/curriculum": "Curriculum", "/alumni": "Alumni",
    "/member": "Member", "/reports": "Reports", "/recruiting": "Recruiting", "/login": "Login",
    "/signup": "Join", "/find-id": "Find ID", "/find-password": "Find Password", "/reset-password": "Reset Password",
    "/member/edit": "My Profile", "/lounge": "Schedule", "/lounge/schedule": "Schedule",
    "/lounge/interviews": "Interviews", "/lounge/case-study": "Case Study", "/lounge/notices": "공지", "/admin": "Admin", "/admin/profiles": "Member Profiles",
  };
  const title = (detailContext?.label === "공지" ? "공지" : titles[pathname] ?? "HYFE(하이페) 한양금융공학회") + (pathname === "/" ? "" : " | HYFE 한양금융공학회");
  const description = ROUTE_DESCRIPTIONS[pathname] ?? SHARE_DESCRIPTION;
  const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  const noindex = NOINDEX_PATHS.has(pathname) || detailContext?.label === "공지";
  return {
    title,
    description,
    keywords: SITE_KEYWORDS,
    // 카카오톡 · 메신저 공유 미리보기 (1200×630)
    metadataBase: new URL(SITE_URL),
    alternates: { canonical: rawPathname.split("?")[0] || "/" },   // 대표 주소 표시 (검색엔진용)
    applicationName: "HYFE 한양금융공학회",
    openGraph: {
      type: "website", locale: "ko_KR", siteName: "HYFE 한양금융공학회", url: pathname,
      title, description,
      images: [{ url: "/design/mockup/img/og.jpg", width: 1200, height: 630, alt: "HYFE 한양대학교 금융공학회" }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/design/mockup/img/og.jpg"] },
    ...(googleVerification ? { verification: { google: googleVerification } } : {}),
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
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
  const routeClass = frontend ? bodyClassForPath(pathname, user?.role, denied, isConsentLocked(user)) : "";
  return (
    <html lang="ko">
      <head>
        {pathname === "/" ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: HOME_JSON_LD }} /> : null}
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

function bodyClassForPath(pathname: string, role?: "VISITOR" | "PENDING_USER" | "MEMBER" | "INTERVIEW_REVIEWER" | "ADMIN", denied = false, consentLocked = false): string {
  const classes = ["js"];
  if (role && hasRoleAtLeast(role, "MEMBER")) classes.push("is-member");
  if (consentLocked) classes.push("is-consent-locked");   // 정보공개 미동의 회원: 다른 학회원 명단을 가림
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
