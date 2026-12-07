import {
  AdminProfileManager,
  type AdminMemberEntry,
  type Career,
  type Team,
  type UserRole,
} from "@/components/frontend/AdminProfileManager";
import { FrontendPage } from "@/components/frontend/FrontendPage";
import { requireRole } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";

export const dynamic = "force-dynamic";

type JoinedRow = {
  userId: string;
  loginId: string;
  userName: string;
  role: UserRole;
  userCohort: number | null;
  userTeam: Team | null;
  rejectedAt: string | null;
  profileId: string | null;
  profileName: string | null;
  profileCohort: number | null;
  profileTeam: Team | null;
  department: string | null;
  studentYear: number | null;
  careers: Career[] | null;
  roleTitle: string | null;
  isExecutive: boolean | null;
  executiveCohort: number | null;
  sortOrder: number | null;
  photoUrl: string | null;
  publicConsentAt: string | null;
};

type StandaloneRow = {
  id: string;
  name: string;
  cohort: number | null;
  team: Team | null;
  department: string | null;
  studentYear: number | null;
  careers: Career[] | null;
  roleTitle: string | null;
  isExecutive: boolean;
  executiveCohort: number | null;
  sortOrder: number;
  photoUrl: string | null;
  publicConsentAt: string | null;
};

export default async function AdminProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string | string[] }>;
}) {
  const actor = await requireRole("ADMIN");
  const requested = (await searchParams).profile;
  const initialSelectedId = (Array.isArray(requested) ? requested[0] : requested)?.slice(0, 80) ?? null;

  const [userRows, standaloneRows] = await Promise.all([
    query<JoinedRow>(
      `SELECT u.id AS "userId", u.login_id AS "loginId", u.name AS "userName", u.role, u.cohort AS "userCohort",
        u.team AS "userTeam", u.rejected_at AS "rejectedAt",
        p.id AS "profileId", p.name AS "profileName", p.cohort AS "profileCohort", p.team AS "profileTeam",
        p.department, p.student_year AS "studentYear", p.careers, p.role_title AS "roleTitle",
        p.is_executive AS "isExecutive", p.executive_cohort AS "executiveCohort", p.sort_order AS "sortOrder",
        CASE WHEN p.photo_key IS NOT NULL THEN '/api/profiles/'||p.id||'/photo' ELSE NULL END AS "photoUrl",
        p.public_consent_at AS "publicConsentAt"
       FROM users u
       LEFT JOIN member_profiles p ON p.user_id = u.id AND p.deleted_at IS NULL
       WHERE u.deleted_at IS NULL AND u.role <> 'ADMIN'
       ORDER BY COALESCE(p.cohort, u.cohort) DESC NULLS LAST, COALESCE(p.sort_order, 0) ASC, COALESCE(p.name, u.name) ASC
       LIMIT 500`,
    ),
    query<StandaloneRow>(
      `SELECT id, name, cohort, team, department, student_year AS "studentYear", careers,
        role_title AS "roleTitle", is_executive AS "isExecutive", executive_cohort AS "executiveCohort",
        sort_order AS "sortOrder",
        CASE WHEN photo_key IS NOT NULL THEN '/api/profiles/'||id||'/photo' ELSE NULL END AS "photoUrl",
        public_consent_at AS "publicConsentAt"
       FROM member_profiles
       WHERE user_id IS NULL AND deleted_at IS NULL
       ORDER BY cohort DESC NULLS LAST, sort_order ASC, name ASC
       LIMIT 500`,
    ),
  ]);

  const initialMembers: AdminMemberEntry[] = [
    ...userRows.map((row) => ({
      key: `user:${row.userId}`,
      userId: row.userId,
      loginId: row.loginId,
      role: row.role,
      rejectedAt: row.rejectedAt,
      profileId: row.profileId,
      name: row.profileName ?? row.userName,
      cohort: row.profileCohort ?? row.userCohort,
      team: row.profileTeam ?? row.userTeam,
      department: row.department,
      studentYear: row.studentYear,
      careers: row.careers ?? [],
      roleTitle: row.roleTitle,
      isExecutive: Boolean(row.isExecutive),
      executiveCohort: row.executiveCohort,
      sortOrder: row.sortOrder ?? 0,
      photoUrl: row.photoUrl,
      publicConsentAt: row.publicConsentAt,
    })),
    ...standaloneRows.map((row) => ({
      key: `profile:${row.id}`,
      userId: null,
      loginId: null,
      role: null,
      rejectedAt: null,
      profileId: row.id,
      name: row.name,
      cohort: row.cohort,
      team: row.team,
      department: row.department,
      studentYear: row.studentYear,
      careers: row.careers ?? [],
      roleTitle: row.roleTitle,
      isExecutive: row.isExecutive,
      executiveCohort: row.executiveCohort,
      sortOrder: row.sortOrder,
      photoUrl: row.photoUrl,
      publicConsentAt: row.publicConsentAt,
    })),
  ].sort((a, b) => {
    const ca = a.cohort ?? -1;
    const cb = b.cohort ?? -1;
    if (ca !== cb) return cb - ca;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.name.localeCompare(b.name, "ko");
  });

  return (
    <FrontendPage
      article={
        <AdminProfileManager
          initialMembers={initialMembers}
          initialSelectedId={initialSelectedId}
          actorId={actor.id}
        />
      }
    />
  );
}
