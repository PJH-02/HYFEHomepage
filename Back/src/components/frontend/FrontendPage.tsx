import { headers } from "next/headers";
import { redirect } from "next/navigation";
import parse from "html-react-parser";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast, type Role } from "@/lib/authorization/roles";
import { getFrontendBootstrap } from "@/lib/frontend/bootstrap";
import { authoredMarkup } from "@/lib/frontend/generated/source";
import { FrontendRuntime } from "@/components/frontend/FrontendRuntime";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { AuthoredWriteAction } from "@/components/frontend/AuthoredWriteAction";
import { authoredWriteAction } from "@/components/frontend/authored-actions";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { domToReact } from "html-react-parser";
import { authoredDetailContext, normalizeAuthoredPath } from "@/lib/navigation/frontend-paths";
import { AdminMemberManagement } from "@/components/frontend/AdminMemberManagement";
import { AdminApplications } from "@/components/frontend/AdminApplications";

const REQUIRED_ROLE: Record<string, Role> = {
  "/member/edit": "MEMBER",
  "/lounge": "MEMBER",
  "/lounge/schedule": "MEMBER",
  "/lounge/case-study": "MEMBER",
  "/lounge/interviews": "MEMBER",
  "/lounge/notices": "MEMBER",
  "/admin": "ADMIN",
  "/admin/profiles": "ADMIN",
};

const INTERVIEW_DENIED_TITLE = "면접 후기 이용 권한이 필요합니다";
const INTERVIEW_DENIED_MESSAGE = "관리자에게 열람·작성 권한을 요청해 주세요.";
const ARTICLE_SNAP_OVERRIDE = "html{scroll-snap-type:none !important}.real-page > section{scroll-snap-align:none !important}";

function containsId(children: unknown, id: string): boolean {
  if (!Array.isArray(children)) return false;
  return children.some((child) => {
    const node = child as { attribs?: Record<string, string>; children?: unknown };
    if (node.attribs?.id === id) return true;
    return containsId(node.children, id);
  });
}

function loginUrl(pathname: string): string {
  const localPath = pathname.startsWith("/") && !pathname.startsWith("//") ? pathname : "/";
  return "/login?next=" + encodeURIComponent(localPath) + "&gate=1";
}

function resetPasswordMarkup(): string {
  const form = [
    '<form class="auth-card" id="resetPwForm" novalidate>',
    '<p class="auth-lead">새 비밀번호를 입력해 계정 비밀번호를 변경합니다.</p>',
    '<div class="field" data-f="rpPassword"><label class="field__label" for="rpPassword">새 비밀번호</label><div class="field__wrap field__wrap--trail"><input class="field__control" id="rpPassword" type="password" placeholder="8자 이상" autocomplete="new-password"><button class="field__trail-btn" type="button" aria-label="비밀번호 보기" data-pw="rpPassword"><svg class="icon"><use href="#i-eye"/></svg></button></div><p class="field__helper" hidden></p></div>',
    '<div class="field" data-f="rpPasswordConfirm"><label class="field__label" for="rpPasswordConfirm">비밀번호 확인</label><div class="field__wrap field__wrap--trail"><input class="field__control" id="rpPasswordConfirm" type="password" placeholder="한 번 더 입력" autocomplete="new-password"><button class="field__trail-btn" type="button" aria-label="비밀번호 보기" data-pw="rpPasswordConfirm"><svg class="icon"><use href="#i-eye"/></svg></button></div><p class="field__helper" hidden></p></div>',
    '<button class="btn btn--primary btn--l auth-submit" type="submit">비밀번호 변경</button>',
    '<div class="auth-result" id="rpResult" role="status" hidden></div><p class="auth-links"><a href="/login">로그인</a></p>',
    '</form>',
  ].join("");
  return authoredMarkup
    .replace('<li aria-current="page">Find Password</li>', '<li aria-current="page">Reset Password</li>')
    .replace('<h1 class="page-hero__title" id="findPwTitle" tabindex="-1">Find Password</h1>', '<h1 class="page-hero__title" id="findPwTitle" tabindex="-1">Reset Password</h1>')
    .replace('<section class="block auth" aria-label="비밀번호 찾기">', '<section class="block auth" aria-label="비밀번호 재설정">')
    .replace(/<form class="auth-card" id="findPwForm"[\s\S]*?<\/form>/, form);
}

export async function FrontendPage({ article }: { article?: ReactNode } = {}) {
  const requestHeaders = await headers();
  const rawPathname = requestHeaders.get("x-hyfe-pathname") ?? "/";
  const pathname = normalizeAuthoredPath(rawPathname);
  const detailContext = authoredDetailContext(rawPathname);
  const isInterviewRoute = pathname === "/lounge/interviews";
  const requirement = detailContext?.requiredRole ?? REQUIRED_ROLE[pathname] ?? (pathname.startsWith("/lounge/") ? "MEMBER" : undefined);
  const user = requirement ? await getSessionUser() : null;
  if (pathname === "/member/edit") {
    const params = new URLSearchParams(requestHeaders.get("x-hyfe-search") ?? "");
    const target = params.get("profile");
    if (target && user?.role === "ADMIN") redirect(`/admin/profiles?profile=${encodeURIComponent(target)}`);
  }
  let denial: string | undefined;
  let interviewDenied = false;

  if (requirement) {
    if (!user || user.role === "PENDING_USER") redirect(loginUrl(rawPathname));
    if (isInterviewRoute && !hasRoleAtLeast(user.role, "INTERVIEW_REVIEWER")) {
      interviewDenied = true;
      denial = INTERVIEW_DENIED_MESSAGE;
    } else if (!hasRoleAtLeast(user.role, requirement)) {
      redirect("/login?status=forbidden");
    }
  }

  const bootstrap = await getFrontendBootstrap(rawPathname, denial);
  if (detailContext?.label === "공지") bootstrap.articleTitle = "공지";
  const isMember = Boolean(bootstrap.session && ["MEMBER", "INTERVIEW_REVIEWER", "ADMIN"].includes(bootstrap.session.role));
  const isAdmin = bootstrap.session?.role === "ADMIN";
  const interviewNotice = interviewDenied
    ? <AuthoredArticle eyebrow="면접 후기" title={INTERVIEW_DENIED_TITLE} metadata={null} backHref="/lounge">{INTERVIEW_DENIED_MESSAGE}</AuthoredArticle>
    : undefined;
  const articleContent = interviewNotice ?? article;
  const writeAction = articleContent ? null : authoredWriteAction(pathname, bootstrap.session?.role);
  const markup = pathname.startsWith("/lounge/notices") || detailContext?.label === "공지"
    ? authoredMarkup.replace('<li><a href="/lounge">Lounge</a></li><li aria-current="page">Schedule</li>', '<li><a href="/lounge">Lounge</a></li><li aria-current="page">공지</li>')
    : authoredMarkup;
  return <>
    {articleContent || pathname === "/admin" ? <style>{ARTICLE_SNAP_OVERRIDE}</style> : null}
    {parse(pathname === "/reset-password" ? resetPasswordMarkup() : markup, { replace(node) {
      if (!("attribs" in node)) return undefined;
      const element = node as { attribs: Record<string, string>; name: string; children?: Parameters<typeof domToReact>[0] };
      const label = element.attribs["aria-label"];
      const classNames = element.attribs.class?.split(/\s+/) ?? [];
      if (writeAction) {
        if (pathname === "/reports" && element.name === "div" && classNames.includes("rpt-bar")) {
          return <div className={element.attribs.class}>{domToReact(element.children ?? [])}<AuthoredWriteAction {...writeAction} /></div>;
        }
        if ((pathname === "/lounge/interviews" || pathname === "/lounge/case-study" || pathname === "/lounge/notices") && element.name === "div" && classNames.includes("iv-bar")) {
          const targetId = pathname === "/lounge/interviews" ? "ivType" : pathname === "/lounge/notices" ? "noticeBoardTitle" : "csType";
          if (containsId(element.children, targetId)) {
            return <div className={element.attribs.class}>{domToReact(element.children ?? [])}<AuthoredWriteAction {...writeAction} /></div>;
          }
        }
      }
      if (articleContent && element.name === "section" && ((pathname === "/reports" && label === "리포트 목록") || (pathname === "/lounge/interviews" && label === "면접 후기 목록") || (pathname === "/lounge/case-study" && label === "Case Study") || (pathname === "/lounge" && label === "일정표") || (pathname === "/lounge/notices" && label === "일정표" && rawPathname.startsWith("/lounge/notices")) || (pathname === "/admin/profiles" && element.attribs.id === "editBody"))) {
        return <><div hidden inert aria-hidden="true">{domToReact(element.children ?? [])}</div>{articleContent}</>;
      }
      if (pathname === "/admin/profiles" && element.name === "h1" && element.attribs.id === "editTitle") return <h1 id="editTitle" className={element.attribs.class} tabIndex={-1}>Member Profiles</h1>;
      if ((pathname === "/lounge/notices" || detailContext?.label === "공지") && element.name === "h1" && element.attribs.id === "schPageTitle") return <h1 id="schPageTitle" className={element.attribs.class} tabIndex={-1}>공지</h1>;
      if (pathname === "/lounge/notices" && element.name === "a") {
        if (element.attribs.href === "/lounge/notices") element.attribs["aria-current"] = "page";
        if (element.attribs.href === "/lounge/schedule") delete element.attribs["aria-current"];
      }
      if (!isMember && (classNames.includes("member-bar") || "data-member" in element.attribs)) return <></>;
      if (isMember && "data-guest" in element.attribs) return <></>;
      if (isMember && "data-member" in element.attribs) delete element.attribs.hidden;
      if (!isAdmin && classNames.includes("admin-only")) return <></>;
      if (element.attribs.id === "meName") return <strong id="meName">{bootstrap.session?.name ?? ""}</strong>;
      if (element.attribs.id === "meGen") {
        const cohort = (bootstrap.session as { cohort?: number | null } | null)?.cohort;
        return <span id="meGen">{cohort == null ? "" : `${cohort}기`}</span>;
      }
      if (pathname === "/admin" && element.attribs.id === "adminPage") {
        return <div id="adminPage" className={element.attribs.class}>{domToReact(element.children ?? [])}<div className="container"><button type="button" data-admin-refresh className="btn btn--secondary">회원 목록 새로고침</button><p id="adminResult" role="status" aria-live="polite" hidden /><AdminApplications /><AdminMemberManagement actorId={bootstrap.session?.id ?? ""} /></div></div>;
      }
      return undefined;
    }, transform(node) {
      // HTML boolean attributes are true by presence; React expects a boolean prop.
      if (isValidElement<{ inert?: string | boolean }>(node) && typeof node.props.inert === "string") {
        return cloneElement(node, { inert: true });
      }
      return node as string | ReactElement | null;
    } })}
    <FrontendRuntime bootstrap={bootstrap} />
  </>;
}
