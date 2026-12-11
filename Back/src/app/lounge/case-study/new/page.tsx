import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { CaseStudyEditor } from "@/components/member/CaseStudyEditor";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function NewCaseStudyPage() {
  try {
    await requireRole("MEMBER");
  } catch {
    return <FrontendPage />;
  }

  return (
    <FrontendPage
      article={
        <AuthoredEditor eyebrow="Case Study" title="Case Study 작성" lead="행사 날짜, 팀별 발표자, 발표 자료를 올립니다.">
          <CaseStudyEditor mode="create" />
        </AuthoredEditor>
      }
    />
  );
}
