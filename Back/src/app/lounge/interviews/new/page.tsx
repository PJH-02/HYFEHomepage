import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { PostEditor } from "@/components/boards/PostEditor";
import { INTERVIEW_CATEGORY_OPTIONS, INTERVIEW_COMPANY_TYPE_OPTIONS } from "@/lib/board-policy/post-categories";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function NewInterviewPage() {
  try {
    await requireRole("INTERVIEW_REVIEWER");
  } catch {
    return <FrontendPage />;
  }
  return (
    <FrontendPage
      article={
        <AuthoredEditor
          eyebrow="Interviews"
          title="면접 후기 작성"
          lead="외부 공유가 가능한 범위에서 전형 흐름과 준비 포인트를 작성해 주세요."
        >
          <PostEditor
            appearance="authored"
            endpoint="/api/lounge/interviews"
            categoryOptions={INTERVIEW_CATEGORY_OPTIONS}
            categoryLabel="직무"
            companyTypeOptions={INTERVIEW_COMPANY_TYPE_OPTIONS}
            initialCategory="research"
            initialCompanyType="securities-firm"
            allowAttachments={false}
            interviewMetadata={{}}
            successHref="/lounge/interviews"
            cancelHref="/lounge/interviews"
          />
        </AuthoredEditor>
      }
    />
  );
}
