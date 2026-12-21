import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { canViewReportPost } from "@/lib/authorization/member-content";
import { TEAM_ROUTE_CONFIG, type TeamSlug } from "@/lib/board-policy/team-routes";
import { getEditablePost, getReadablePost, listAttachments } from "@/lib/db/post-repository";
import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { ArticleAttachments } from "@/components/frontend/ArticleAttachments";
import { PostDeleteButton } from "@/components/frontend/PostDeleteButton";

export async function TeamDetailPage({ team, id }: { team: TeamSlug; id: string }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try {
    user = await requireRole("MEMBER");
  } catch {
    redirect(`/login?next=${encodeURIComponent(`/lounge/teams/${team}/${id}`)}&gate=1`);
  }
  const config = TEAM_ROUTE_CONFIG[team];
  const readable = await getReadablePost({ id, expectedBoardType: config.boardType, actorRole: user.role });
  const post = readable && canViewReportPost(user, readable) ? readable : null;   // 학회원 공개 팀 자료는 정보공개 동의 회원·관리자·작성자만
  if (!post) return <FrontendPage article={<AuthoredArticle eyebrow={config.koreanLabel} title="자료를 찾을 수 없습니다" metadata={null} backHref={`/lounge/teams/${team}`}>요청한 자료가 없거나 열람 권한이 없습니다.</AuthoredArticle>} />;
  const attachments = await listAttachments(id);
  const basePath = `/lounge/teams/${team}`;
  const canEdit = await getEditablePost({ id, expectedBoardType: config.boardType, actor: user });
  return <FrontendPage article={<AuthoredArticle eyebrow={config.koreanLabel} title={post.title} backHref={basePath} metadata={<><span>작성자 HYFE 팀</span><span>작성일 {post.createdAt.slice(0, 10)}</span><span>조회수 {post.viewCount}</span></>} editHref={canEdit ? `${basePath}/${id}/edit` : undefined} actions={canEdit ? <PostDeleteButton id={id} redirectHref={basePath} label="자료" /> : undefined}><p>{post.content}</p><ArticleAttachments attachments={attachments} /></AuthoredArticle>} />;
}
