import { AccessNotice } from "@/components/auth/AccessNotice";
import { CaseStudyEditor } from "@/components/member/CaseStudyEditor";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function NewCaseStudyPage() {
  try {
    await requireRole("MEMBER");
  } catch (error) {
    return <AccessNotice message={(error as Error).message} />;
  }

  return (
    <main className="section">
      <div className="narrow">
        <div className="sectionHeader"><h2>Case Study 작성</h2><p className="sectionLead">행사 내용과 팀별 발표자를 기록합니다.</p></div>
        <CaseStudyEditor mode="create" />
      </div>
    </main>
  );
}
