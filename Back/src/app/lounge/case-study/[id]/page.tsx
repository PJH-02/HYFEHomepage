import { redirect } from "next/navigation";
import { CaseStudyDeleteButton, type CaseStudyPresenter } from "@/components/member/CaseStudyEditor";
import { getSessionUser, requireRole } from "@/lib/auth/session";
import { listAttachments } from "@/lib/db/post-repository";
import { query } from "@/lib/db/postgres";
import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { ArticleAttachments } from "@/components/frontend/ArticleAttachments";

export const dynamic = "force-dynamic";

type CaseStudyRow = {
  id: string;
  authorId: string;
  title: string;
  content: string;
  category: string | null;
  eventDate: string | null;
  presenters: CaseStudyPresenter[] | null;
  createdAt: string;
};

export default async function CaseStudyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    await requireRole("MEMBER");
  } catch {
    redirect(`/login?next=${encodeURIComponent(`/lounge/case-study/${id}`)}&gate=1`);
  }
  const post = (await query<CaseStudyRow>(
    `SELECT id, author_id AS "authorId", title, content, category, event_date AS "eventDate",
      presenters, created_at AS "createdAt"
     FROM posts WHERE id = $1 AND board_type = 'CASE_STUDY' AND deleted_at IS NULL LIMIT 1`,
    [id],
  ))[0];
  if (!post) return <FrontendPage article={<AuthoredArticle eyebrow="Case Study" title="자료를 찾을 수 없습니다" metadata={null} backHref="/lounge/case-study">요청한 Case Study가 없거나 열람 권한이 없습니다.</AuthoredArticle>} />;

  const [attachments, actor] = await Promise.all([listAttachments(id), getSessionUser()]);
  const canManage = actor?.role === "ADMIN" || actor?.id === post.authorId;
  const teamLabels: Record<CaseStudyPresenter["team"], string> = { DERIVATIVES: "파생", QUANT: "퀀트", IBD: "IBD", RESEARCH: "리서치" };

  return <FrontendPage article={<AuthoredArticle eyebrow={post.category ?? "Case Study"} title={post.title} backHref="/lounge/case-study" metadata={<><span>등록일 {post.createdAt.slice(0, 10)}</span>{post.eventDate ? <span>행사일 {post.eventDate.slice(0, 10)}</span> : null}</>} editHref={canManage ? `/lounge/case-study/${id}/edit` : undefined} actions={canManage ? <CaseStudyDeleteButton id={id} appearance="authored" /> : null}>
    {post.presenters?.length ? <section><h3>발표자</h3><ul>{post.presenters.map((presenter) => <li key={presenter.team}>{teamLabels[presenter.team] ?? presenter.team}: {presenter.name}</li>)}</ul></section> : null}
    <p>{post.content}</p><ArticleAttachments attachments={attachments} />
  </AuthoredArticle>} />;
}
