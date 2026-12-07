import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { PostEditor } from "@/components/boards/PostEditor";
import { requireRole } from "@/lib/auth/session";
import { getEditablePost } from "@/lib/db/post-repository";
import { redirect } from "next/navigation";
import { NOTICE_CATEGORY_OPTIONS } from "@/lib/board-policy/post-categories";

export const dynamic = "force-dynamic";
export default async function EditNoticePage({ params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try { user = await requireRole("ADMIN"); } catch { redirect("/login?status=forbidden"); }
  const { id } = await params;
  const post = await getEditablePost({ id, expectedBoardType: "MEMBER_NOTICE", actor: { id: user.id, role: user.role } });
  if (!post) return <FrontendPage article={<AuthoredArticle eyebrow="공지" title="공지를 찾을 수 없습니다" metadata={null} backHref="/lounge/notices">요청한 공지가 없거나 수정 권한이 없습니다.</AuthoredArticle>} />;
  return <FrontendPage article={<AuthoredEditor eyebrow="HYFE NOTICE" title="공지 수정"><PostEditor appearance="authored" endpoint={`/api/posts/${encodeURIComponent(id)}`} initialTitle={post.title} initialContent={post.content} initialCategory={post.category} categoryOptions={NOTICE_CATEGORY_OPTIONS} categoryLabel="분류" allowAttachments={false} successHref={`/lounge/notices/${encodeURIComponent(id)}`} cancelHref={`/lounge/notices/${encodeURIComponent(id)}`} /></AuthoredEditor>} />;
}
