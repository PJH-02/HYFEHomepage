import type { Metadata } from "next";
import { headers } from "next/headers";
import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { isTeamBoardType } from "@/lib/board-policy/board-policy";
import { categoryLabel } from "@/lib/board-policy/post-categories";
import { safeReportReturnTo } from "@/lib/navigation/frontend-paths";
import { getEditablePost, getPost, getPublicReadablePost, getReadablePost, listAttachments } from "@/lib/db/post-repository";
import { ArticleAttachments } from "@/components/frontend/ArticleAttachments";
import { PostDeleteButton } from "@/components/frontend/PostDeleteButton";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const post = await getPublicReadablePost((await params).id);
  if (!post) {
    return { robots: { index: false, follow: false, noarchive: true } };
  }
  const title = `${post.title} | HYFE 한양금융공학회`;
  const normalizedContent = post.content.replace(/\s+/g, " ").trim();
  const description = normalizedContent
    ? normalizedContent.slice(0, 150)
    : `${post.title} — HYFE 한양금융공학회 공개 리포트`;
  const url = `/reports/${post.id}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title,
      description,
      url,
    },
  };
}

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const requestHeaders = await headers();
  const requestedReturn = new URLSearchParams(requestHeaders.get("x-hyfe-search") ?? "").get("returnTo");
  const safeReturn = safeReportReturnTo(requestedReturn);
  const { id } = await params;
  const user = await getSessionUser();
  let post = await getPublicReadablePost(id);
  if (!post && user && hasRoleAtLeast(user.role, "MEMBER")) {
    const candidate = await getPost(id);
    if (candidate && (candidate.boardType === "PUBLIC_REPORT" || isTeamBoardType(candidate.boardType))) {
      post = await getReadablePost({ id, expectedBoardType: candidate.boardType, actorRole: user.role });
    }
  }
  if (!post) {
    return <FrontendPage article={<AuthoredArticle eyebrow="자료" title="자료를 찾을 수 없습니다" metadata={null} backHref={safeReturn}>요청한 자료가 없거나 열람 권한이 없습니다.</AuthoredArticle>} />;
  }
  const [attachments, editable] = await Promise.all([
    listAttachments(id),
    user ? getEditablePost({ id, expectedBoardType: post.boardType, actor: user }) : Promise.resolve(null),
  ]);
  const isMarket = post.boardType.startsWith("TEAM_");
  const label = isMarket ? "시황" : categoryLabel(post.category, "자료");
  const editHref = !editable ? undefined : `/reports/${id}/edit`;   // 팀 자료도 새 디자인 수정 화면(올린 사람 · 관리자)
  return <FrontendPage article={<AuthoredArticle eyebrow={label} title={post.title} backHref={safeReturn} metadata={<><span>작성일 {post.createdAt.slice(0, 10)}</span><span>첨부파일 {attachments.length}개</span></>} editHref={editHref} actions={editable ? <PostDeleteButton id={id} redirectHref={safeReturn} label="자료" /> : undefined}><p>{post.content}</p><ArticleAttachments attachments={attachments} /></AuthoredArticle>} />;
}
