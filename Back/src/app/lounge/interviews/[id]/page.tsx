import articleStyles from "@/components/frontend/AuthoredArticle.module.css";
import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { InterviewProtected } from "@/components/interview/InterviewProtected";
import { categoryLabel } from "@/lib/board-policy/post-categories";
import { requireRole } from "@/lib/auth/session";
import { canEditPost } from "@/lib/authorization/roles";
import { getReadablePost, recordInterviewViewed } from "@/lib/db/post-repository";
import { listAttachments } from "@/lib/db/post-repository";
import { ArticleAttachments } from "@/components/frontend/ArticleAttachments";

export const dynamic = "force-dynamic";

export default async function InterviewDetailPage({ params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try {
    user = await requireRole("INTERVIEW_REVIEWER");
  } catch {
    return <FrontendPage />;
  }
  const { id } = await params;
  const post = await getReadablePost({ id, expectedBoardType: "INTERVIEW_REVIEW", actorRole: user.role });
  if (!post) {
    return <FrontendPage article={<AuthoredArticle eyebrow="면접 후기" title="후기를 찾을 수 없습니다" metadata={null} backHref="/lounge/interviews">요청한 면접 후기가 없거나 열람 권한이 없습니다.</AuthoredArticle>} />;
  }
  await recordInterviewViewed({ actorId: user.id, postId: id });
  const attachments = await listAttachments(id);
  const editable = canEditPost({ userId: user.id, userRole: user.role, postAuthorId: post.authorId });

  return <FrontendPage article={<div className={articleStyles.protected}><InterviewProtected watermark={`${user.name} / ${user.loginId}`}><AuthoredArticle eyebrow="회원" title={post.title} backHref="/lounge/interviews" metadata={<><span>직무 {categoryLabel(post.category, "미지정")}</span><span>회사 유형 {categoryLabel(post.companyType, "미지정")}</span><span>작성일 {post.createdAt.slice(0, 10)}</span><span>조회수 {post.viewCount}</span></>} editHref={editable ? `/lounge/interviews/${id}/edit` : undefined}><p>{post.content}</p><ArticleAttachments attachments={attachments} /></AuthoredArticle></InterviewProtected></div>} />;
}
