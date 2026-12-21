import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";
import { authoredDetailContext, isAuthoredEditorPath } from "@/lib/navigation/frontend-paths";
import { canViewMemberOnlyContent } from "@/lib/authorization/member-content";
import { getPublicHistory, getPublicRecruitingSettings } from "@/lib/integration/public-content";

export type IntegrationBootstrap = {
  sessionSafe: SessionUser | null;
  latestCohort: number;
  profiles: Record<string, unknown>[];
  reports: Record<string, unknown>[];
  applications: Record<string, unknown>[];
  interviews: Record<string, unknown>[];
  cases: Record<string, unknown>[];
  schedule: Record<string, unknown>[];
  recruiting: Record<string, unknown> | null;
  history: Record<string, unknown>[];
  alumni: Record<string, unknown>[];
};

function stringParam(params:Record<string,string|string[]|undefined>,key:string){const value=params[key];return typeof value==="string"?value.trim():"";}

export async function getIntegrationBootstrap(path:string,searchParams:Record<string,string|string[]|undefined>={},actor?:IntegrationBootstrap["sessionSafe"]):Promise<IntegrationBootstrap>{
 if(actor===undefined)actor=await getSessionUser();
 const member=Boolean(actor&&["MEMBER","INTERVIEW_REVIEWER","ADMIN"].includes(actor.role)),memberContent=canViewMemberOnlyContent(actor),admin=actor?.role==="ADMIN",profileEdit=path==="/member/edit"||path.startsWith("/member/edit/"),editor=isAuthoredEditorPath(path),detail=Boolean(authoredDetailContext(path));
 const wantsProfiles=!editor&&(path==="/member"||path==="/member/edit"||path.startsWith("/member/edit/")),wantsReports=!editor&&!detail&&(path.includes("report")||path==="/"),wantsInterviews=Boolean(!editor&&!detail&&actor&&["INTERVIEW_REVIEWER","ADMIN"].includes(actor.role)&&path.includes("interview"));
 const wantsCases=member&&!editor&&!detail&&(path.includes("case")||path==="/lounge"||path==="/lounge/schedule"),wantsSchedule=member&&(path==="/lounge"||path==="/lounge/schedule");
 const wantsApplications=admin&&path==="/admin",wantsHistory=path==="/history",wantsAlumni=path==="/alumni";
 function reportRows(){const homeOnly=path==="/";const filters=["(p.board_type='PUBLIC_REPORT' OR p.board_type IN ('TEAM_IB_OUTPUT','TEAM_RESEARCH_OUTPUT','TEAM_DERIVATIVES_OUTPUT','TEAM_QUANT_OUTPUT'))","p.deleted_at IS NULL","COALESCE(p.category,'') <> 'notice'",homeOnly?"p.visibility='PUBLIC'":"(p.visibility='PUBLIC' OR (($1::boolean OR p.author_id=$2::text) AND p.board_type IN ('PUBLIC_REPORT','TEAM_IB_OUTPUT','TEAM_RESEARCH_OUTPUT','TEAM_DERIVATIVES_OUTPUT','TEAM_QUANT_OUTPUT')))"];const values:unknown[]=homeOnly?[]:[memberContent,member&&actor?actor.id:null];
  const team=stringParam(searchParams,"team");if(team){values.push(team.toUpperCase());filters.push(`COALESCE(p.team,CASE p.board_type WHEN 'TEAM_IB_OUTPUT' THEN 'IBD' WHEN 'TEAM_RESEARCH_OUTPUT' THEN 'RESEARCH' WHEN 'TEAM_DERIVATIVES_OUTPUT' THEN 'DERIVATIVES' WHEN 'TEAM_QUANT_OUTPUT' THEN 'QUANT' ELSE 'RESEARCH' END)=$${values.length}`);}
  const sub=stringParam(searchParams,"subKind");if(sub){values.push(sub);filters.push(`p.sub_kind=$${values.length}`);}
  const category=stringParam(searchParams,"category");if(category){values.push(category);filters.push(`(CASE WHEN p.board_type LIKE 'TEAM_%' THEN 'market' ELSE p.category END)=$${values.length}`);}
  const q=stringParam(searchParams,"q").slice(0,120);if(q){values.push(`%${q}%`);filters.push(`(p.title ILIKE $${values.length} OR COALESCE(p.subject,'') ILIKE $${values.length} OR COALESCE(u.name,'') ILIKE $${values.length})`);}
  return query<Record<string,unknown>>(`SELECT p.id,p.board_type AS "boardType",p.title,CASE WHEN p.board_type LIKE 'TEAM_%' THEN 'market' ELSE p.category END AS category,p.company_type AS "companyType",COALESCE(p.team,CASE p.board_type WHEN 'TEAM_IB_OUTPUT' THEN 'IBD' WHEN 'TEAM_RESEARCH_OUTPUT' THEN 'RESEARCH' WHEN 'TEAM_DERIVATIVES_OUTPUT' THEN 'DERIVATIVES' WHEN 'TEAM_QUANT_OUTPUT' THEN 'QUANT' ELSE 'RESEARCH' END) AS team,p.sub_kind AS "subKind",p.subject,p.cohort,p.author_id AS "authorId",u.name AS "authorName",p.visibility,p.view_count AS "viewCount",p.download_count AS "downloadCount",p.created_at AS "createdAt",EXISTS(SELECT 1 FROM attachments a WHERE a.post_id=p.id AND a.deleted_at IS NULL AND a.mime_type='application/pdf' AND a.original_filename ILIKE '%.pdf') AS "hasPdf" FROM posts p LEFT JOIN users u ON u.id=p.author_id WHERE ${filters.join(" AND ")} ORDER BY p.created_at DESC LIMIT ${homeOnly?4:100}`,values);}

 const [recruiting,profiles,reports,interviews,cases,schedule,applications,history,alumni]=await Promise.all([
  getPublicRecruitingSettings(),
  wantsProfiles?query<Record<string,unknown>>("SELECT p.id,CASE WHEN p.public_consent_at IS NOT NULL OR $1::boolean OR p.user_id=$2::text THEN p.user_id ELSE NULL END AS \"userId\",p.name,p.cohort,p.team,p.department,p.student_year AS \"studentYear\",CASE WHEN p.public_consent_at IS NOT NULL OR $1::boolean OR p.user_id=$2::text THEN p.careers ELSE '[]'::jsonb END AS careers,p.role_title AS \"roleTitle\",p.is_executive AS \"isExecutive\",p.executive_cohort AS \"executiveCohort\",p.sort_order AS \"sortOrder\",CASE WHEN p.photo_key IS NOT NULL THEN '/api/profiles/'||p.id||'/photo'||COALESCE('#fit='||p.photo_frame,'') ELSE NULL END AS \"photoUrl\",p.public_consent_at AS \"publicConsentAt\" FROM member_profiles p LEFT JOIN users u ON u.id=p.user_id WHERE p.deleted_at IS NULL AND (p.user_id IS NULL OR u.deleted_at IS NULL) AND ((p.public_consent_at IS NOT NULL AND p.cohort IS NOT NULL AND (p.user_id IS NULL OR u.role IN ('MEMBER','INTERVIEW_REVIEWER','ADMIN'))) OR ($3::boolean AND ($1::boolean OR p.user_id=$2::text))) ORDER BY p.cohort DESC NULLS LAST,p.sort_order,p.name LIMIT 500",[admin,actor?.id??null,profileEdit]):[],
  wantsReports?reportRows():[],
  wantsInterviews?query<Record<string,unknown>>("SELECT p.id,p.title,left(p.content,1000) AS content,p.subject,p.company_type AS \"companyType\",p.department,p.employment_type AS \"employmentType\",p.cohort,p.author_id AS \"authorId\",u.name AS \"authorName\",p.created_at AS \"createdAt\" FROM posts p LEFT JOIN users u ON u.id=p.author_id WHERE p.board_type='INTERVIEW_REVIEW' AND p.deleted_at IS NULL ORDER BY p.created_at DESC LIMIT 100"):[],
  wantsCases?query<Record<string,unknown>>("SELECT p.id,p.title,p.cohort,p.event_date AS \"eventDate\",p.presenters,p.author_id AS \"authorId\",u.name AS \"authorName\",p.created_at AS \"createdAt\",(SELECT a.id FROM attachments a WHERE a.post_id=p.id AND a.deleted_at IS NULL ORDER BY a.created_at,a.id LIMIT 1) AS \"attachmentId\" FROM posts p LEFT JOIN users u ON u.id=p.author_id WHERE p.board_type='CASE_STUDY' AND p.deleted_at IS NULL ORDER BY p.created_at DESC LIMIT 100"):[],
  wantsSchedule?query<Record<string,unknown>>("SELECT id,title,description,starts_at AS \"startsAt\",ends_at AS \"endsAt\",scope,source_post_id AS \"sourcePostId\",recurrence FROM schedule_events WHERE deleted_at IS NULL ORDER BY starts_at LIMIT 300"):[],
  wantsApplications?query<Record<string,unknown>>("SELECT id,login_id AS \"loginId\",name,cohort,team,created_at AS \"createdAt\",CASE WHEN rejected_at IS NOT NULL THEN 'REJECTED' WHEN role='PENDING_USER' THEN 'PENDING' ELSE 'APPROVED' END AS status FROM users WHERE deleted_at IS NULL AND role IN ('PENDING_USER','MEMBER','INTERVIEW_REVIEWER','ADMIN') ORDER BY created_at DESC"):[],
  wantsHistory?getPublicHistory():[],
  wantsAlumni?query<Record<string,unknown>>("SELECT id,CASE WHEN show_name THEN name ELSE NULL END AS name,cohort,industry,CASE WHEN show_company THEN company ELSE NULL END AS company,CASE WHEN show_role_title THEN role_title ELSE NULL END AS \"roleTitle\",CASE WHEN show_name OR show_company OR show_role_title THEN profile_text ELSE NULL END AS \"profileText\" FROM alumni_profiles WHERE deleted_at IS NULL AND consent_at IS NOT NULL ORDER BY created_at DESC LIMIT 300"):[],
 ]);
 return {sessionSafe:actor??null,latestCohort:Number((recruiting as {cohort?:number}|null)?.cohort??39),profiles,reports,applications,interviews,cases,schedule,recruiting,history,alumni};
}
