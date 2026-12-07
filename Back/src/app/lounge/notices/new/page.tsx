import { FrontendPage } from "@/components/frontend/FrontendPage";
import { AuthoredEditor } from "@/components/frontend/AuthoredEditor";
import { PostEditor } from "@/components/boards/PostEditor";
import { requireRole } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { NOTICE_CATEGORY_OPTIONS } from "@/lib/board-policy/post-categories";

export const dynamic = "force-dynamic";
export default async function NewNoticePage() {
  try { await requireRole("ADMIN"); } catch { redirect("/login?status=forbidden"); }
  return <FrontendPage article={<AuthoredEditor eyebrow="HYFE NOTICE" title="공지 작성" lead="회원에게 전달할 공지 내용을 작성하세요."><PostEditor appearance="authored" endpoint="/api/member/notices" categoryOptions={NOTICE_CATEGORY_OPTIONS} categoryLabel="분류" initialCategory="general" allowAttachments={false} successHref="/lounge/notices" cancelHref="/lounge/notices" /></AuthoredEditor>} />;
}
