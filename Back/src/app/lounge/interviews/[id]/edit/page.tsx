import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { PostEditor } from "@/components/boards/PostEditor";
import { INTERVIEW_CATEGORY_OPTIONS, INTERVIEW_COMPANY_TYPE_OPTIONS } from "@/lib/board-policy/post-categories";
import { requireRole } from "@/lib/auth/session";
import { getEditablePost } from "@/lib/db/post-repository";
import { query } from "@/lib/db/postgres";

export const dynamic = "force-dynamic";

export default async function EditInterviewPage({ params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try {
    user = await requireRole("INTERVIEW_REVIEWER");
  } catch {
    return <FrontendPage />;
  }
  const { id } = await params;
  const post = await getEditablePost({ id, expectedBoardType: "INTERVIEW_REVIEW", actor: { id: user.id, role: user.role } });
  if (!post) {
    return (
      <FrontendPage
        article={
          <AuthoredArticle eyebrow="면접 후기" title="후기를 찾을 수 없습니다" metadata={null} backHref="/lounge/interviews">
            요청한 면접 후기가 없거나 수정 권한이 없습니다.
          </AuthoredArticle>
        }
      />
    );
  }
  const extra = (await query<{ subject: string | null; department: string | null; employment_type: string | null; cohort: number | null }>(
    "SELECT subject, department, employment_type, cohort FROM posts WHERE id = $1 AND board_type = 'INTERVIEW_REVIEW' AND deleted_at IS NULL LIMIT 1",
    [id],
  ))[0] ?? null;

  return (
    <FrontendPage
      article={
        <AuthoredEditor eyebrow="Interviews" title="면접 후기 수정">
          <PostEditor
            appearance="authored"
            endpoint={`/api/lounge/interviews/${id}`}
            initialTitle={post.title}
            initialContent={post.content}
            initialCategory={post.category}
            initialCompanyType={post.companyType}
            categoryOptions={INTERVIEW_CATEGORY_OPTIONS}
            categoryLabel="직무"
            companyTypeOptions={INTERVIEW_COMPANY_TYPE_OPTIONS}
            allowAttachments={false}
            interviewMetadata={{
              subject: extra?.subject ?? null,
              department: extra?.department ?? null,
              employmentType: extra?.employment_type ?? null,
              cohort: extra?.cohort ?? null,
            }}
            successHref="/lounge/interviews"
            cancelHref="/lounge/interviews"
          />
        </AuthoredEditor>
      }
    />
  );
}
