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
  return post ? {} : { robots: { index: false, follow: false, noarchive: true } };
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
  const teamSlug = ({ TEAM_DERIVATIVES_OUTPUT: "derivatives", TEAM_QUANT_OUTPUT: "quant", TEAM_IB_OUTPUT: "ib", TEAM_RESEARCH_OUTPUT: "research" } as const)[post.boardType as "TEAM_DERIVATIVES_OUTPUT" | "TEAM_QUANT_OUTPUT" | "TEAM_IB_OUTPUT" | "TEAM_RESEARCH_OUTPUT"];
  const editHref = !editable ? undefined : teamSlug ? `/lounge/teams/${teamSlug}/${id}/edit` : `/reports/${id}/edit`;
  return <FrontendPage article={<AuthoredArticle eyebrow={label} title={post.title} backHref={safeReturn} metadata={<><span>작성일 {post.createdAt.slice(0, 10)}</span><span>첨부파일 {attachments.length}개</span></>} editHref={editHref} actions={editable ? <PostDeleteButton id={id} redirectHref={safeReturn} label="자료" /> : undefined}><p>{post.content}</p><ArticleAttachments attachments={attachments} /></AuthoredArticle>} />;
}
