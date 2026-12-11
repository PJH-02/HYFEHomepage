import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { CaseStudyEditor, type CaseStudyInitial, type CaseStudyPresenter } from "@/components/member/CaseStudyEditor";
import { requireRole } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";

export const dynamic = "force-dynamic";

type CaseStudyRow = CaseStudyInitial & { authorId: string };

function notice(title: string, message: string) {
  return (
    <FrontendPage
      article={
        <AuthoredArticle eyebrow="Case Study" title={title} metadata={null} backHref="/lounge/case-study">
          {message}
        </AuthoredArticle>
      }
    />
  );
}

export default async function EditCaseStudyPage({ params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try {
    user = await requireRole("MEMBER");
  } catch {
    return <FrontendPage />;
  }
  const { id } = await params;
  const post = (await query<CaseStudyRow>(
    `SELECT id, author_id AS "authorId", title, content, event_date AS "eventDate", presenters
     FROM posts WHERE id = $1 AND board_type = 'CASE_STUDY' AND deleted_at IS NULL LIMIT 1`,
    [id],
  ))[0];
  if (!post) return notice("Case Study를 찾을 수 없습니다", "요청한 Case Study가 없거나 삭제되었습니다.");
  if (user.role !== "ADMIN" && user.id !== post.authorId) return notice("수정 권한이 없습니다", "작성자 또는 관리자만 수정할 수 있습니다.");

  const initial: CaseStudyInitial = {
    id: post.id,
    title: post.title,
    content: post.content,
    eventDate: post.eventDate,
    presenters: (post.presenters ?? []) as CaseStudyPresenter[],
  };
  return (
    <FrontendPage
      article={
        <AuthoredEditor eyebrow="Case Study" title="Case Study 수정">
          <CaseStudyEditor initial={initial} mode="edit" />
        </AuthoredEditor>
      }
    />
  );
}
