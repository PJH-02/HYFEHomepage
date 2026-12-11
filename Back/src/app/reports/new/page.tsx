import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { PostEditor } from "@/components/boards/PostEditor";
import { requireRole } from "@/lib/auth/session";
import { REPORT_CATEGORY_OPTIONS } from "@/lib/board-policy/post-categories";

export const dynamic = "force-dynamic";

export default async function NewReportPage() {
  try {
    await requireRole("ADMIN");
  } catch {
    return (
      <FrontendPage
        article={
          <AuthoredArticle eyebrow="Reports" title="관리자 로그인이 필요합니다" metadata={null} backHref="/reports">
            공개 레포트는 관리자만 작성할 수 있습니다.
          </AuthoredArticle>
        }
      />
    );
  }

  return (
    <FrontendPage
      article={
        <AuthoredEditor
          eyebrow="Reports"
          title="자료 업로드"
          lead="관리자 계정으로만 공개 게시판 자료를 등록할 수 있습니다."
        >
          <PostEditor
            appearance="authored"
            endpoint="/api/reports"
            categoryOptions={REPORT_CATEGORY_OPTIONS}
            initialCategory="corporate"
            reportMetadata={{}}
            subKindLabel="자료 분야"
            hideContent
            allowVisibility
            initialVisibility="PUBLIC"
            successHref="/reports"
            cancelHref="/reports"
          />
        </AuthoredEditor>
      }
    />
  );
}
