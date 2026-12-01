import Link from "next/link";
import { AccessNotice } from "@/components/auth/AccessNotice";
import { CaseStudyDeleteButton, type CaseStudyPresenter } from "@/components/member/CaseStudyEditor";
import { getSessionUser, requireRole } from "@/lib/auth/session";
import { listAttachments } from "@/lib/db/post-repository";
import { query } from "@/lib/db/postgres";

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
  try {
    await requireRole("MEMBER");
  } catch (error) {
    return <AccessNotice message={(error as Error).message} />;
  }
  const { id } = await params;
  const post = (await query<CaseStudyRow>(
    `SELECT id, author_id AS "authorId", title, content, category, event_date AS "eventDate",
      presenters, created_at AS "createdAt"
     FROM posts WHERE id = $1 AND board_type = 'CASE_STUDY' AND deleted_at IS NULL LIMIT 1`,
    [id],
  ))[0];
  if (!post) return <main className="section container"><h1>Case Study를 찾을 수 없습니다.</h1><Link className="button secondary" href="/lounge/case-study">목록</Link></main>;

  const [attachments, actor] = await Promise.all([listAttachments(id), getSessionUser()]);
  const canManage = actor?.role === "ADMIN" || actor?.id === post.authorId;
  const teamLabels: Record<CaseStudyPresenter["team"], string> = { DERIVATIVES: "파생", QUANT: "퀀트", IBD: "IBD", RESEARCH: "리서치" };

  return (
    <main className="section">
      <div className="container articleShell">
        <header className="articleHead">
          <span className="tag">{post.category ?? "Case Study"}</span>
          <h2>{post.title}</h2>
          <div className="metaRow"><span>등록일 {post.createdAt.slice(0, 10)}</span>{post.eventDate ? <span>행사일 {post.eventDate.slice(0, 10)}</span> : null}</div>
          <div className="actionRow"><Link className="button secondary" href="/lounge/case-study">목록</Link>{canManage ? <><Link className="button secondary" href={`/lounge/case-study/${id}/edit`}>수정</Link><CaseStudyDeleteButton id={id} /></> : null}</div>
        </header>

        {post.presenters?.length ? <section className="summaryBox"><h3>발표자</h3><ul>{post.presenters.map((presenter) => <li key={presenter.team}>{teamLabels[presenter.team] ?? presenter.team}: {presenter.name}</li>)}</ul></section> : null}
        <section className="summaryBox"><h3>내용</h3><p className="muted" style={{ whiteSpace: "pre-wrap" }}>{post.content}</p></section>
        {attachments.length ? <section className="summaryBox"><h3>첨부파일</h3><div className="actionRow">{attachments.map((attachment) => <a className="button" href={`/api/attachments/${attachment.id}/download`} key={attachment.id}>{attachment.originalFilename} 다운로드</a>)}</div></section> : null}
      </div>
    </main>
  );
}
