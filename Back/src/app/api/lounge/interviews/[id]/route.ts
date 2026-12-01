import { NextResponse } from "next/server";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast, canEditPost } from "@/lib/authorization/roles";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { query, transaction } from "@/lib/db/postgres";
import { recordInterviewViewed } from "@/lib/db/post-repository";
import { interviewFields, type InterviewFields } from "@/lib/integration/interview-fields";

type Interview = InterviewFields & { id: string; authorId: string; createdAt: string };
type Access = { response: NextResponse } | { actor: SessionUser; post: Interview };
async function access(id: string): Promise<Access> {
  const actor = await getSessionUser();
  if (!actor) return { response: NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 }) };
  if (!hasRoleAtLeast(actor.role, "INTERVIEW_REVIEWER")) return { response: NextResponse.json({ ok: false, message: "면접 후기 이용 권한이 필요합니다." }, { status: 403 }) };
  const post = (await query<Interview>('SELECT id,title,content,category,company_type AS "companyType",subject,department,employment_type AS "employmentType",cohort,author_id AS "authorId",created_at AS "createdAt" FROM posts WHERE id=$1 AND board_type=\'INTERVIEW_REVIEW\' AND deleted_at IS NULL', [id]))[0];
  return post ? { actor, post } : { response: NextResponse.json({ ok: false, message: "후기를 찾을 수 없습니다." }, { status: 404 }) };
}
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const result = await access((await params).id); if ("response" in result) return result.response;
  await recordInterviewViewed({ actorId: result.actor.id, postId: result.post.id });
  return NextResponse.json({ ok: true, post: result.post });
}
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = rejectCrossOriginMutation(request); if (csrf) return csrf;
  const { id } = await params, result = await access(id); if ("response" in result) return result.response;
  if (!canEditPost({ userId: result.actor.id, userRole: result.actor.role, postAuthorId: result.post.authorId })) return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  try {
    const data = interviewFields(await request.json(), result.post), now = new Date().toISOString();
    await transaction(async client => {
      const updated = await client.query("UPDATE posts SET title=$2,content=$3,category=$4,company_type=$5,subject=$6,department=$7,employment_type=$8,cohort=$9,updated_at=$10 WHERE id=$1 AND deleted_at IS NULL RETURNING id", [id,data.title,data.content,data.category,data.companyType,data.subject,data.department,data.employmentType,data.cohort,now]);
      if (!updated.rows.length) throw new Error("후기를 찾을 수 없습니다.");
      await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'POST_UPDATED','post',$2,'{}'::jsonb,$3)", [result.actor.id,id,now]);
    });
    return NextResponse.json({ ok: true, id });
  } catch (error) { return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 400 }); }
}
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = rejectCrossOriginMutation(request); if (csrf) return csrf;
  const { id } = await params, result = await access(id); if ("response" in result) return result.response;
  if (!canEditPost({ userId: result.actor.id, userRole: result.actor.role, postAuthorId: result.post.authorId })) return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  await transaction(async client => {
    const now = new Date().toISOString();
    await client.query("UPDATE posts SET deleted_at=$2,updated_at=$2 WHERE id=$1", [id,now]);
    await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'POST_DELETED','post',$2,'{}'::jsonb,$3)", [result.actor.id,id,now]);
  });
  return NextResponse.json({ ok: true });
}
