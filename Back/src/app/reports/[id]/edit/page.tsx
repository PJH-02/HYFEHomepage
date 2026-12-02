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

export default async function EditReportPage({ params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try {
    user = await requireRole("ADMIN");
  } catch {
    return (
      <FrontendPage
        article={
          <AuthoredArticle eyebrow="Reports" title="관리자 로그인이 필요합니다" metadata={null} backHref="/reports">
            공개 자료 수정은 관리자만 가능합니다.
          </AuthoredArticle>
        }
      />
    );
  }
  const { id } = await params;
  const post = await getPost(id);
  const editableBoard = post?.boardType === "PUBLIC_REPORT" || post?.boardType === "RECRUIT_MATERIAL";
  if (!post || !editableBoard || !canEditPost({ userId: user.id, userRole: user.role, postAuthorId: post.authorId })) {
    return (
      <FrontendPage
        article={
          <AuthoredArticle eyebrow="Reports" title="자료를 찾을 수 없습니다" metadata={null} backHref="/reports">
            요청한 자료가 없거나 수정 권한이 없습니다.
          </AuthoredArticle>
        }
      />
    );
  }
  const isPublicReport = post.boardType === "PUBLIC_REPORT";
  const categoryOptions = post.boardType === "RECRUIT_MATERIAL" ? RECRUIT_CATEGORY_OPTIONS : REPORT_CATEGORY_OPTIONS;
  const reportMetadata = isPublicReport
    ? (await query<{ team: string | null; subKind: string | null; subject: string | null; cohort: number | null }>(
        'SELECT team,sub_kind AS "subKind",subject,cohort FROM posts WHERE id=$1', [id],
      ))[0]
    : undefined;

  return (
    <FrontendPage
      article={
        <AuthoredEditor eyebrow="Reports" title="공개 자료 수정">
          <PostEditor
            appearance="authored"
            endpoint={`/api/posts/${id}`}
            initialTitle={post.title}
            initialContent={post.content}
            initialCategory={post.category}
            categoryOptions={categoryOptions}
            reportMetadata={reportMetadata}
            allowVisibility={isPublicReport}
            initialVisibility={post.visibility}
            successHref="/reports"
            cancelHref="/reports"
          />
        </AuthoredEditor>
      }
    />
  );
}
