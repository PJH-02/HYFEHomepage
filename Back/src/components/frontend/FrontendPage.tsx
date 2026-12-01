import { headers } from "next/headers";
import { redirect } from "next/navigation";
import parse from "html-react-parser";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast, type Role } from "@/lib/authorization/roles";
import { getFrontendBootstrap } from "@/lib/frontend/bootstrap";
import { authoredMarkup } from "@/lib/frontend/generated/source";
import { FrontendRuntime } from "@/components/frontend/FrontendRuntime";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import type { ReactNode } from "react";
import { domToReact } from "html-react-parser";
import { normalizeAuthoredPath } from "@/lib/navigation/frontend-paths";

const REQUIRED_ROLE: Record<string, Role> = {
  "/member/edit": "MEMBER",
  "/lounge": "MEMBER",
  "/lounge/schedule": "MEMBER",
  "/lounge/case-study": "MEMBER",
  "/lounge/interviews": "MEMBER",
  "/admin": "ADMIN",
};

const INTERVIEW_DENIED_TITLE = "면접 후기 이용 권한이 필요합니다";
const INTERVIEW_DENIED_MESSAGE = "관리자에게 열람·작성 권한을 요청해 주세요.";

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
  const isInterviewRoute = pathname === "/lounge/interviews";
  const isInterviewList = (rawPathname.replace(/\/$/, "") || "/") === "/lounge/interviews";
  const requirement = REQUIRED_ROLE[pathname] ?? (pathname.startsWith("/lounge/") ? "MEMBER" : undefined);
  const user = requirement ? await getSessionUser() : null;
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
  const isMember = Boolean(bootstrap.session && ["MEMBER", "INTERVIEW_REVIEWER", "ADMIN"].includes(bootstrap.session.role));
  const isAdmin = bootstrap.session?.role === "ADMIN";
  const canWriteInterview = Boolean(bootstrap.session && hasRoleAtLeast(bootstrap.session.role, "INTERVIEW_REVIEWER"));
  const interviewNotice = interviewDenied
    ? <AuthoredArticle eyebrow="면접 후기" title={INTERVIEW_DENIED_TITLE} metadata={null} backHref="/lounge">{INTERVIEW_DENIED_MESSAGE}</AuthoredArticle>
    : undefined;
  const articleContent = interviewNotice ?? article;
  return <>
    {parse(pathname === "/reset-password" ? resetPasswordMarkup() : authoredMarkup, { replace(node) {
      if (!("attribs" in node)) return undefined;
      const element = node as { attribs: Record<string, string>; name: string; children?: Parameters<typeof domToReact>[0] };
      const label = element.attribs["aria-label"];
      const classNames = element.attribs.class?.split(/\s+/) ?? [];
      if (isInterviewList && canWriteInterview && element.name === "p" && classNames.includes("iv-note")) {
        return <p className={element.attribs.class}>{domToReact(element.children ?? [])}<a href="/lounge/interviews/new" style={{ color: "var(--hy-blue)", textDecoration: "underline", marginInlineStart: "var(--sp-3)" }}>후기 작성</a></p>;
      }
      if (articleContent && element.name === "section" && ((pathname === "/reports" && label === "리포트 목록") || (pathname === "/lounge/interviews" && label === "면접 후기 목록"))) {
        return <><div hidden inert aria-hidden="true">{domToReact(element.children ?? [])}</div>{articleContent}</>;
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
      return undefined;
    } })}
    <FrontendRuntime bootstrap={bootstrap} />
  </>;
}
