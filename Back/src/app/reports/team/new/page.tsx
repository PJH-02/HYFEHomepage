import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredArticle } from "@/components/frontend/AuthoredArticle";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { PostEditor } from "@/components/boards/PostEditor";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function NewTeamReportPage() {
  try {
    await requireRole("MEMBER");
  } catch {
    return (
      <FrontendPage
        article={
          <AuthoredArticle eyebrow="Reports" title="회원 로그인이 필요합니다" metadata={null} backHref="/reports">
            팀 자료는 승인된 회원만 올릴 수 있습니다.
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
          title="팀 자료 작성"
          lead="팀과 자료 분야(IPO · M&A · 산업 · 기업 등)를 고르고 PDF를 첨부하면 Reports 목록에 올라갑니다."
        >
          <PostEditor
            appearance="authored"
            endpoint="/api/reports/team"
            reportMetadata={{}}
            allowVisibility
            initialVisibility="PRIVATE"
            subKindLabel="자료 분야"
            contentOptional
            attachmentAccept="application/pdf,.pdf"
            attachmentHint="리포트·발표 자료 PDF를 올려 주세요. 여러 개를 함께 올릴 수 있습니다."
            successHref="/reports"
            cancelHref="/reports"
          />
        </AuthoredEditor>
      }
    />
  );
}
