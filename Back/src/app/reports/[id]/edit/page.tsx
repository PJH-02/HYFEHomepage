import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { PostEditor } from "@/components/boards/PostEditor";
import { canEditPost } from "@/lib/authorization/roles";
import { requireRole } from "@/lib/auth/session";
import { REPORT_CATEGORY_OPTIONS, RECRUIT_CATEGORY_OPTIONS } from "@/lib/board-policy/post-categories";
import { getPost } from "@/lib/db/post-repository";
import { query } from "@/lib/db/postgres";

export const dynamic = "force-dynamic";

// 팀 자료(회원이 「자료 업로드」로 올린 것)는 올린 사람 본인과 관리자가, 공개 레포트·리크루팅 자료는 관리자가 수정한다.
const TEAM_BOARDS = new Set(["TEAM_DERIVATIVES_OUTPUT", "TEAM_QUANT_OUTPUT", "TEAM_IB_OUTPUT", "TEAM_RESEARCH_OUTPUT"]);
const TEAM_OF_BOARD: Record<string, string> = { TEAM_DERIVATIVES_OUTPUT: "DERIVATIVES", TEAM_QUANT_OUTPUT: "QUANT", TEAM_IB_OUTPUT: "IBD", TEAM_RESEARCH_OUTPUT: "RESEARCH" };

function notice(title: string, body: string) {
  return (
    <FrontendPage
      article={
        <AuthoredArticle eyebrow="Reports" title={title} metadata={null} backHref="/reports">
          {body}
        </AuthoredArticle>
      }
    />
  );
}

export default async function EditReportPage({ params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try {
    user = await requireRole("MEMBER");
  } catch {
    return notice("회원 로그인이 필요합니다", "자료 수정은 올린 사람과 관리자만 할 수 있습니다.");
  }
  const { id } = await params;
  const post = await getPost(id);
  const isTeam = Boolean(post && TEAM_BOARDS.has(post.boardType));
  const adminBoard = post?.boardType === "PUBLIC_REPORT" || post?.boardType === "RECRUIT_MATERIAL";
  const allowed = post && (isTeam
    ? canEditPost({ userId: user.id, userRole: user.role, postAuthorId: post.authorId })
    : adminBoard && user.role === "ADMIN");
  if (!post || !allowed) return notice("자료를 찾을 수 없습니다", "요청한 자료가 없거나 수정 권한이 없습니다.");

  const isPublicReport = post.boardType === "PUBLIC_REPORT";
  const hasReportMetadata = isPublicReport || isTeam;
  const categoryOptions = post.boardType === "RECRUIT_MATERIAL" ? RECRUIT_CATEGORY_OPTIONS : REPORT_CATEGORY_OPTIONS;
  const stored = hasReportMetadata
    ? (await query<{ team: string | null; subKind: string | null; subject: string | null; cohort: number | null }>(
        'SELECT team,sub_kind AS "subKind",subject,cohort FROM posts WHERE id=$1', [id],
      ))[0]
    : undefined;
  const reportMetadata = stored && isTeam ? { ...stored, team: stored.team ?? TEAM_OF_BOARD[post.boardType] } : stored;

  return (
    <FrontendPage
      article={
        <AuthoredEditor eyebrow="Reports" title="자료 수정">
          <PostEditor
            appearance="authored"
            endpoint={`/api/posts/${id}`}
            initialTitle={post.title}
            initialContent={post.content}
            initialCategory={post.category}
            categoryOptions={isTeam ? [] : categoryOptions}
            reportMetadata={reportMetadata}
            subKindLabel="자료 분야"
            hideContent={hasReportMetadata}
            allowVisibility={hasReportMetadata}
            initialVisibility={post.visibility}
            attachmentAccept={isTeam ? "application/pdf,.pdf" : undefined}
            attachmentHint={isTeam ? "PDF를 더 올리려면 여기서 고르세요. 이미 올린 파일은 그대로 남습니다." : undefined}
            successHref={`/reports/${id}`}
            cancelHref={`/reports/${id}`}
          />
        </AuthoredEditor>
      }
    />
  );
}
