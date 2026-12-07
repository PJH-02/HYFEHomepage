import { AdminProfileManager, type AdminProfileItem } from "@/components/frontend/AdminProfileManager";
import { FrontendPage } from "@/components/frontend/FrontendPage";
import { requireRole } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";

export const dynamic = "force-dynamic";

export default async function AdminProfilesPage({ searchParams }: { searchParams: Promise<{ profile?: string | string[] }> }) {
  await requireRole("ADMIN");
  const requested = (await searchParams).profile;
  const initialSelectedId = (Array.isArray(requested) ? requested[0] : requested)?.slice(0, 80) ?? null;
  const profiles = await query<AdminProfileItem>(
    `SELECT id, user_id AS "userId", name, cohort, team, department, student_year AS "studentYear", careers,
      role_title AS "roleTitle", is_executive AS "isExecutive", executive_cohort AS "executiveCohort", sort_order AS "sortOrder",
      CASE WHEN photo_key IS NOT NULL THEN '/api/profiles/'||id||'/photo' ELSE NULL END AS "photoUrl",
      public_consent_at AS "publicConsentAt"
     FROM member_profiles WHERE deleted_at IS NULL
     ORDER BY cohort DESC NULLS LAST, sort_order ASC, name ASC LIMIT 500`,
  );

  return (
    <FrontendPage
      article={
        <AdminProfileManager
          initialProfiles={profiles.map((profile) => ({ ...profile, careers: profile.careers ?? [] }))}
          initialSelectedId={initialSelectedId}
        />
      }
    />
  );
}
