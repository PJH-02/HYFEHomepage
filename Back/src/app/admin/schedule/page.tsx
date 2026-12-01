import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { ScheduleManager } from "@/components/admin/ScheduleManager";
import { requireRole } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";

export const dynamic = "force-dynamic";

type ScheduleEvent = {
  id: string;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  scope: "ALL" | "DERIVATIVES" | "QUANT" | "IBD" | "RESEARCH";
  recurrence: "WEEKLY_MON_THU" | null;
  sourcePostId: string | null;
};

export default async function AdminSchedulePage() {
  await requireRole("ADMIN");
  const events = await query<ScheduleEvent>(
    `SELECT id, title, description, starts_at AS "startsAt", ends_at AS "endsAt", scope,
      recurrence, source_post_id AS "sourcePostId"
     FROM schedule_events WHERE deleted_at IS NULL ORDER BY starts_at ASC LIMIT 500`,
  );

  return (
    <AdminShell activeHref="/admin/schedule" title="일정 관리" description="수동 일정을 관리합니다. Case Study 연동 일정은 게시글에서 관리합니다." action={<Link className="button secondary" href="/admin/profiles">프로필 관리</Link>}>
      <ScheduleManager initialEvents={events} />
    </AdminShell>
  );
}
