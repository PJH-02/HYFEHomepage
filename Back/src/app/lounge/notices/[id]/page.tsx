import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { requireRole } from "@/lib/auth/session";
import { getReadablePost } from "@/lib/db/post-repository";
import { PostDeleteButton } from "@/components/frontend/PostDeleteButton";

export const dynamic = "force-dynamic";
export default async function NoticeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try { user = await requireRole("MEMBER"); } catch { return <FrontendPage />; }
  const { id } = await params;
  const post = await getReadablePost({ id, expectedBoardType: "MEMBER_NOTICE", actorRole: user.role });
  return <FrontendPage article={<AuthoredArticle eyebrow="HYFE NOTICE" title={post?.title ?? "공지를 찾을 수 없습니다"} metadata={post ? <span>작성일 {post.createdAt.slice(0, 10)}</span> : null} backHref="/lounge/notices" editHref={post && user.role === "ADMIN" ? `/lounge/notices/${encodeURIComponent(id)}/edit` : undefined} actions={post && user.role === "ADMIN" ? <PostDeleteButton id={id} redirectHref="/lounge/notices" label="공지" /> : undefined}>{post?.content ?? "요청한 공지가 없거나 열람 권한이 없습니다."}</AuthoredArticle>} />;
}
