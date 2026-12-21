import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { canViewMemberOnlyContent } from "@/lib/authorization/member-content";
import { randomUUID } from "node:crypto";
import { query, transaction } from "@/lib/db/postgres";
import { normalizeTeam, normalizeReportSubKind } from "@/lib/integration/repository";
import { mapReportRow } from "@/lib/integration/frontend-mapper";
import { assertNoForbiddenPostFields } from "@/lib/board-policy/validation";
import { blobAccess, shouldUseBlobStorage } from "@/lib/storage/object-storage";

const REPORT_TEAM_SQL = "COALESCE(team,CASE board_type WHEN 'TEAM_IB_OUTPUT' THEN 'IBD' WHEN 'TEAM_RESEARCH_OUTPUT' THEN 'RESEARCH' WHEN 'TEAM_DERIVATIVES_OUTPUT' THEN 'DERIVATIVES' WHEN 'TEAM_QUANT_OUTPUT' THEN 'QUANT' ELSE 'RESEARCH' END)";

function boundedInt(value: string | null, fallback: number, min: number, max: number): number {
  if (value === null || value.trim() === "") return fallback;
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => "\\" + char);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const actor = await getSessionUser();
  const memberContent = canViewMemberOnlyContent(actor);
  const page = boundedInt(url.searchParams.get("page"), 1, 1, 10000);
  const pageSize = boundedInt(url.searchParams.get("pageSize"), 12, 1, 50);
  const values: unknown[] = [];
  const where = ["deleted_at IS NULL", "(board_type='PUBLIC_REPORT' OR board_type IN ('TEAM_IB_OUTPUT','TEAM_RESEARCH_OUTPUT','TEAM_DERIVATIVES_OUTPUT','TEAM_QUANT_OUTPUT'))", "COALESCE(category,'') <> 'notice'"];
  // 학회원 공개 자료: 정보공개에 동의한 회원·관리자만 (동의 안 한 회원은 본인이 올린 자료만)
  if (memberContent) where.push("TRUE");
  else if (actor && hasRoleAtLeast(actor.role, "MEMBER")) { values.push(actor.id); where.push(`(visibility='PUBLIC' OR author_id=$${values.length})`); }
  else where.push("visibility='PUBLIC'");
  const countPredicate = where.join(" AND ");
  const countValues = [...values];
  const teamParam = url.searchParams.get("team");
  if (teamParam) {
    const team = normalizeTeam(teamParam);
    if (team) { values.push(team); where.push(`${REPORT_TEAM_SQL}=$${values.length}`); }
  }
  const subKindParam = url.searchParams.get("subKind");
  if (subKindParam) {
    const subKind = normalizeReportSubKind(subKindParam);
    if (subKind) {
      values.push(subKind.toLowerCase());
      where.push("lower(COALESCE(NULLIF(sub_kind,''),CASE WHEN lower(COALESCE(category,'')) IN ('corporate','company','industry','ipo','m&a','macro','product','ap','mm','fe') THEN category END))=($" + values.length + "::text)");
    }
  }
  const category = url.searchParams.get("category"); if (category) { values.push(category); where.push("(CASE WHEN board_type IN ('TEAM_IB_OUTPUT','TEAM_RESEARCH_OUTPUT','TEAM_DERIVATIVES_OUTPUT','TEAM_QUANT_OUTPUT') THEN 'market' ELSE category END)=$" + values.length); }
  const q = url.searchParams.get("q")?.trim();
  if (q) {
    values.push(`%${escapeLike(q.slice(0, 120))}%`);
    const pattern = "$" + values.length;
    const koreanTeam = `CASE ${REPORT_TEAM_SQL} WHEN 'DERIVATIVES' THEN '파생상품팀' WHEN 'QUANT' THEN '퀀트팀' WHEN 'IBD' THEN 'IBD팀' ELSE '리서치팀' END`;
    const kind = "CASE lower(COALESCE(NULLIF(sub_kind,''),category,'')) WHEN 'corporate' THEN '기업' WHEN 'company' THEN '기업' WHEN 'industry' THEN '산업' WHEN 'ipo' THEN 'IPO' WHEN 'm&a' THEN 'M&A' WHEN 'macro' THEN '매크로' WHEN 'product' THEN '상품' WHEN 'other' THEN '기타' ELSE COALESCE(NULLIF(sub_kind,''),category,'') END";
    where.push(`(concat(COALESCE(NULLIF(subject,''),company_type,''),title,${koreanTeam},${kind}) ILIKE ${pattern} ESCAPE '\\' OR ${REPORT_TEAM_SQL} ILIKE ${pattern} ESCAPE '\\')`);
  }
  const predicate=where.join(" AND ");
  const counts=await query<{total:number}>(`SELECT count(*)::int AS total FROM posts WHERE ${predicate}`,values);
  const total=counts[0]?.total??0; const totalPages=Math.max(1,Math.ceil(total/pageSize)); const safePage=Math.min(page,totalPages);
  const listValues=[...values,pageSize,(safePage-1)*pageSize];
  const posts=await query(`SELECT id,board_type AS "boardType",CASE WHEN board_type IN ('TEAM_IB_OUTPUT','TEAM_RESEARCH_OUTPUT','TEAM_DERIVATIVES_OUTPUT','TEAM_QUANT_OUTPUT') THEN 'market' ELSE category END AS category,visibility,company_type AS "companyType",${REPORT_TEAM_SQL} AS team,sub_kind AS "subKind",subject,cohort,title,author_id AS "authorId",view_count AS "viewCount",download_count AS "downloadCount",created_at AS "createdAt",updated_at AS "updatedAt",EXISTS(SELECT 1 FROM attachments a WHERE a.post_id=posts.id AND a.deleted_at IS NULL AND a.mime_type='application/pdf' AND a.original_filename ILIKE '%.pdf') AS "hasPdf" FROM posts WHERE ${predicate} ORDER BY created_at DESC LIMIT $${values.length+1} OFFSET $${values.length+2}`,listValues);
  const countsByTeam = await query<{team:string;count:number}>(`SELECT ${REPORT_TEAM_SQL} AS team,count(*)::int AS count FROM posts WHERE ${countPredicate} GROUP BY ${REPORT_TEAM_SQL}`,countValues);
  return NextResponse.json({ok:true,posts,records:posts.map(mapReportRow),total,teamCounts:Object.fromEntries(countsByTeam.map(row=>[row.team,Number(row.count)])),page:safePage,pageSize,totalPages});
}

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, message: "회원 전용 페이지입니다. 로그인 후 이용해 주세요." }, { status: 401 });
  if (!hasRoleAtLeast(user.role, "ADMIN")) return NextResponse.json({ ok: false, message: "공개 레포트 작성은 관리자만 가능합니다." }, { status: 403 });
  try {
    const body=await request.json() as Record<string,unknown>;
    assertNoForbiddenPostFields(body);
    const title=typeof body.title==="string"?body.title.trim():"";
    const content=typeof body.content==="string"?body.content.trim():"";
    const team=body.team===undefined?"RESEARCH":normalizeTeam(body.team);
    const visibility=body.visibility===undefined?"PUBLIC":body.visibility;
    const subKind=normalizeReportSubKind(body.subKind);
    const category=typeof body.category==="string"?body.category.trim():(subKind??"").toLowerCase();   // 분류 칸 없앰(12/11): 자료 분야 값을 그대로
    const subject=body.subject===undefined?null:body.subject;
    const cohort=body.cohort===undefined||body.cohort===null?null:body.cohort;
    if(title.length<1||title.length>180||content.length>100000||!team||!(["PUBLIC","PRIVATE"].includes(String(visibility)))||category.length>80||body.subKind!==undefined&&body.subKind!==null&&body.subKind!==""&&!subKind||subject!==null&&(typeof subject!=="string"||subject.length>180)||cohort!==null&&(!Number.isInteger(cohort)||Number(cohort)<0||Number(cohort)>99))return NextResponse.json({ok:false,message:"리포트 정보가 올바르지 않습니다."},{status:400});
    if(visibility==="PRIVATE"&&shouldUseBlobStorage()&&blobAccess()!=="private")return NextResponse.json({ok:false,message:"Private reports require private Blob storage."},{status:409});
    const id=randomUUID(),now=new Date().toISOString();
    await transaction(async client=>{
      await client.query("INSERT INTO posts(id,board_type,category,visibility,title,content,author_id,team,sub_kind,subject,cohort,created_at,updated_at) VALUES($1,'PUBLIC_REPORT',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)",[id,category,visibility,title,content,user.id,team,subKind,subject,cohort,now]);
      await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'POST_CREATED','post',$2,'{}'::jsonb,$3)",[user.id,id,now]);
    });
    const post={id,boardType:"PUBLIC_REPORT",category,visibility,title,content,authorId:user.id,team,subKind,subject,cohort,viewCount:0,downloadCount:0,createdAt:now,updatedAt:now};
    return NextResponse.json({ ok: true, post });
  } catch (error) {
    return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 400 });
  }
}
