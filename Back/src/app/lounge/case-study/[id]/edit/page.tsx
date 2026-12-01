import { AccessNotice } from "@/components/auth/AccessNotice";
import { CaseStudyEditor, type CaseStudyInitial, type CaseStudyPresenter } from "@/components/member/CaseStudyEditor";
import { getSessionUser, requireRole } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";

export const dynamic = "force-dynamic";

type CaseStudyRow = CaseStudyInitial & { authorId: string };

export default async function EditCaseStudyPage({ params }: { params: Promise<{ id: string }> }) {
  let user;
  try {
    user = await requireRole("MEMBER");
  } catch (error) {
    return <AccessNotice message={(error as Error).message} />;
  }
  const { id } = await params;
  const post = (await query<CaseStudyRow>(
    `SELECT id, author_id AS "authorId", title, content, category, event_date AS "eventDate", presenters
     FROM posts WHERE id = $1 AND board_type = 'CASE_STUDY' AND deleted_at IS NULL LIMIT 1`,
    [id],
  ))[0];
  if (!post) return <main className="section container"><h1>Case Study를 찾을 수 없습니다.</h1></main>;
  const actor = await getSessionUser();
  if (actor?.role !== "ADMIN" && actor?.id !== post.authorId) return <AccessNotice message="작성자 또는 관리자만 수정할 수 있습니다." />;

  const initial: CaseStudyInitial = {
    id: post.id,
    title: post.title,
    content: post.content,
    category: post.category,
    eventDate: post.eventDate,
    presenters: (post.presenters ?? []) as CaseStudyPresenter[],
  };
  return <main className="section"><div className="narrow"><div className="sectionHeader"><h2>Case Study 수정</h2></div><CaseStudyEditor initial={initial} mode="edit" /></div></main>;
}
