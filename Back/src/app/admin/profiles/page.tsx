import Link from "next/link";
import { ProfileManager } from "@/components/admin/ProfileManager";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireRole } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";

export const dynamic = "force-dynamic";

type ProfileRow = {
  id: string;
  userId: string | null;
  name: string;
  cohort: number | null;
  team: "DERIVATIVES" | "QUANT" | "IBD" | "RESEARCH" | null;
  department: string | null;
  studentYear: number | null;
  careers: Array<{ org: string; type: "intern" | "full" }> | null;
  roleTitle: string | null;
  isExecutive: boolean;
  executiveCohort: number | null;
  sortOrder: number;
  publicConsentAt: string | null;
};

export default async function AdminProfilesPage({ searchParams }: { searchParams: Promise<{ profile?: string | string[] }> }) {
  await requireRole("ADMIN");
  const requested = (await searchParams).profile;
  const initialSelectedId = (Array.isArray(requested) ? requested[0] : requested)?.slice(0, 80) ?? null;
  const profiles = await query<ProfileRow>(
    `SELECT id, user_id AS "userId", name, cohort, team, department, student_year AS "studentYear", careers,
      role_title AS "roleTitle", is_executive AS "isExecutive", executive_cohort AS "executiveCohort", sort_order AS "sortOrder",
      public_consent_at AS "publicConsentAt"
     FROM member_profiles WHERE deleted_at IS NULL
     ORDER BY cohort DESC NULLS LAST, sort_order ASC, name ASC LIMIT 500`,
  );

  return (
    <AdminShell activeHref="/admin/profiles" title="프로필 관리" description="회원 프로필과 공개 동의를 관리합니다." action={<Link className="button secondary" href="/admin/schedule">일정 관리</Link>}>
      <ProfileManager initialProfiles={profiles.map((profile) => ({ ...profile, careers: profile.careers ?? [] }))} initialSelectedId={initialSelectedId} />
    </AdminShell>
  );
}
