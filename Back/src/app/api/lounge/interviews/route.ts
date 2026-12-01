import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { transaction } from "@/lib/db/postgres";
import { searchProtectedBoard } from "@/lib/integration/board-search";
import { interviewFields } from "@/lib/integration/interview-fields";

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  if (!hasRoleAtLeast(actor.role, "INTERVIEW_REVIEWER")) return NextResponse.json({ ok: false, message: "면접 후기 이용 권한이 필요합니다." }, { status: 403 });
  return NextResponse.json(await searchProtectedBoard("INTERVIEW_REVIEW", request));
}

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request); if (csrf) return csrf;
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  if (!hasRoleAtLeast(actor.role, "INTERVIEW_REVIEWER")) return NextResponse.json({ ok: false, message: "작성 권한이 없습니다." }, { status: 403 });
  try {
    const data = interviewFields(await request.json());
    const id = randomUUID(), now = new Date().toISOString();
    await transaction(async client => {
      await client.query("INSERT INTO posts(id,board_type,visibility,title,content,author_id,category,company_type,subject,department,employment_type,cohort,created_at,updated_at) VALUES($1,'INTERVIEW_REVIEW','PRIVATE',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)", [id,data.title,data.content,actor.id,data.category,data.companyType,data.subject,data.department,data.employmentType,data.cohort,now]);
      await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'POST_CREATED','post',$2,'{}'::jsonb,$3)", [actor.id,id,now]);
    });
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) { return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 400 }); }
}
