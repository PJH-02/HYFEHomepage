import { AccessNotice } from "@/components/auth/AccessNotice";
import { categoryLabel } from "@/lib/board-policy/post-categories";
import { requireRole } from "@/lib/auth/session";
import { getReadablePost } from "@/lib/db/post-repository";
import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";

export const dynamic = "force-dynamic";

export default async function NoticeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try {
    user = await requireRole("MEMBER");
  } catch (error) {
    return <AccessNotice message={(error as Error).message} />;
  }
  const { id } = await params;
  const post = await getReadablePost({ id, expectedBoardType: "MEMBER_NOTICE", actorRole: user.role });
  if (!post) return <FrontendPage article={<AuthoredArticle eyebrow="Notices" title="공지사항을 찾을 수 없습니다" metadata={null} backHref="/lounge/notices">요청한 공지사항이 없거나 열람 권한이 없습니다.</AuthoredArticle>} />;
  return <FrontendPage article={<AuthoredArticle eyebrow={categoryLabel(post.category, "공지")} title={post.title} metadata={<span>작성일 {post.createdAt.slice(0, 10)}</span>} backHref="/lounge/notices" editHref={user.role === "ADMIN" ? `/lounge/notices/${id}/edit` : undefined}><p>{post.content}</p></AuthoredArticle>} />;
}
