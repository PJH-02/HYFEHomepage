import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { deletePost, getPost, updatePost } from "@/lib/db/post-repository";
import { canReadBoard } from "@/lib/board-policy/board-policy";
import { query, transaction } from "@/lib/db/postgres";
import { normalizeTeam, normalizeReportSubKind } from "@/lib/integration/repository";
import { assertNoForbiddenPostFields } from "@/lib/board-policy/validation";
import { blobAccess, shouldUseBlobStorage } from "@/lib/storage/object-storage";
import { canEditPost, hasRoleAtLeast } from "@/lib/authorization/roles";
import { canViewReportPost, isReportBoardType } from "@/lib/authorization/member-content";

// 팀 자료(TEAM_*_OUTPUT): 팀을 바꾸면 그 팀 게시판으로 옮긴다
const TEAM_BOARD: Record<string, string> = { DERIVATIVES: "TEAM_DERIVATIVES_OUTPUT", QUANT: "TEAM_QUANT_OUTPUT", IBD: "TEAM_IB_OUTPUT", RESEARCH: "TEAM_RESEARCH_OUTPUT" };
const TEAM_BOARDS = new Set(Object.values(TEAM_BOARD));

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const post = await getPost(id);
  if (!post) return NextResponse.json({ ok: false, message: "post not found" }, { status: 404 });
  const user = await getSessionUser();
  const role = user?.role ?? "VISITOR";
  // Reports 자료: 학회원 공개(PRIVATE)는 정보공개 동의 회원·관리자·작성자만
  if (isReportBoardType(post.boardType) && post.visibility === "PRIVATE" ? !canViewReportPost(user, post) : !canReadBoard(post.boardType, role)) return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  return NextResponse.json({ ok: true, post });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, message: "회원 전용 페이지입니다. 로그인 후 이용해 주세요." }, { status: 401 });
  const { id } = await context.params;
  const target=await getPost(id);
  if(target?.boardType==="MEMBER_NOTICE"&&user.role!=="ADMIN")return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});
  if(target?.boardType==="CASE_STUDY")return NextResponse.json({ok:false,message:"Case Study는 lounge/case-study API를 사용해 주세요."},{status:400});
  try {
    const payload=await request.json() as Record<string,unknown>;
    if(target?.boardType==="PUBLIC_REPORT"){
      if(user.role!=="ADMIN")return NextResponse.json({ok:false,message:"공개 리포트 수정은 관리자만 가능합니다."},{status:403});
      assertNoForbiddenPostFields(payload);
      const title=payload.title===undefined?undefined:typeof payload.title==="string"?payload.title.trim():"";
      const content=payload.content===undefined?undefined:typeof payload.content==="string"?payload.content.trim():"";
      const category=payload.category===undefined?undefined:typeof payload.category==="string"?payload.category.trim():"";
      const team=payload.team===undefined?undefined:payload.team===null||payload.team===""?null:normalizeTeam(payload.team);
      const rawSub=payload.subKind===undefined?undefined:payload.subKind;
      const subKind=rawSub===undefined?undefined:normalizeReportSubKind(rawSub);
      const subject=payload.subject===undefined?undefined:payload.subject===null||payload.subject===""?null:typeof payload.subject==="string"?payload.subject.trim():"invalid";
      const cohort=payload.cohort===undefined?undefined:payload.cohort===null||payload.cohort===""?null:Number(payload.cohort);
      const visibility=payload.visibility===undefined?undefined:payload.visibility;
      if(title!==undefined&&(title.length<1||title.length>180)||content!==undefined&&content.length>100000||category!==undefined&&category.length>80||team===null&&payload.team!==null&&payload.team!==""||payload.team!==undefined&&payload.team!==null&&payload.team!==""&&!team||rawSub!==undefined&&rawSub!==null&&rawSub!==""&&!subKind||subject==="invalid"||typeof subject==="string"&&subject.length>180||cohort!==undefined&&cohort!==null&&(!Number.isInteger(cohort)||cohort<0||cohort>99)||visibility!==undefined&&visibility!=="PUBLIC"&&visibility!=="PRIVATE")return NextResponse.json({ok:false,message:"리포트 정보가 올바르지 않습니다."},{status:400});
      if(visibility==="PRIVATE"&&shouldUseBlobStorage()&&blobAccess()!=="private")return NextResponse.json({ok:false,message:"Private reports require private Blob storage."},{status:409});
      const now=new Date().toISOString();
      await transaction(async client=>{
        await client.query("UPDATE posts SET title=CASE WHEN $2::boolean THEN $3 ELSE title END,content=CASE WHEN $4::boolean THEN $5 ELSE content END,category=CASE WHEN $6::boolean THEN $7 ELSE category END,visibility=COALESCE($8,visibility),team=CASE WHEN $9::boolean THEN $10 ELSE team END,sub_kind=CASE WHEN $11::boolean THEN $12 ELSE sub_kind END,subject=CASE WHEN $13::boolean THEN $14 ELSE subject END,cohort=CASE WHEN $15::boolean THEN $16 ELSE cohort END,updated_at=$17 WHERE id=$1 AND board_type='PUBLIC_REPORT' AND deleted_at IS NULL",[id,title!==undefined,title??null,content!==undefined,content??null,category!==undefined,category??null,visibility??null,payload.team!==undefined,team??null,rawSub!==undefined,subKind??null,subject!==undefined,subject??null,cohort!==undefined,cohort??null,now]);
        await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'POST_UPDATED','post',$2,'{}'::jsonb,$3)",[user.id,id,now]);
      });
      const saved=await query("SELECT id,board_type AS \"boardType\",category,visibility,title,content,author_id AS \"authorId\",team,sub_kind AS \"subKind\",subject,cohort,view_count AS \"viewCount\",download_count AS \"downloadCount\",created_at AS \"createdAt\",updated_at AS \"updatedAt\" FROM posts WHERE id=$1 AND deleted_at IS NULL",[id]);
      return NextResponse.json({ok:true,post:saved[0]});
    }
    if(target&&TEAM_BOARDS.has(target.boardType)){
      // 올린 사람 본인 또는 관리자만 (승인된 회원이어야 함)
      if(!hasRoleAtLeast(user.role,"MEMBER")||!canEditPost({userId:user.id,userRole:user.role,postAuthorId:target.authorId}))return NextResponse.json({ok:false,message:"올린 사람과 관리자만 수정할 수 있습니다."},{status:403});
      assertNoForbiddenPostFields(payload);
      const title=payload.title===undefined?undefined:typeof payload.title==="string"?payload.title.trim():"";
      const content=payload.content===undefined?undefined:typeof payload.content==="string"?payload.content.trim():"";
      const team=payload.team===undefined||payload.team===null||payload.team===""?undefined:normalizeTeam(payload.team);
      const rawSub=payload.subKind===undefined?undefined:payload.subKind;
      const subKind=rawSub===undefined?undefined:normalizeReportSubKind(rawSub);
      const subject=payload.subject===undefined?undefined:payload.subject===null||payload.subject===""?null:typeof payload.subject==="string"?payload.subject.trim():"invalid";
      const cohort=payload.cohort===undefined?undefined:payload.cohort===null||payload.cohort===""?null:Number(payload.cohort);
      const visibility=payload.visibility===undefined?undefined:payload.visibility;
      if(title!==undefined&&(title.length<1||title.length>180)||content!==undefined&&content.length>100000||payload.team!==undefined&&payload.team!==null&&payload.team!==""&&!team||rawSub!==undefined&&rawSub!==null&&rawSub!==""&&!subKind||subject==="invalid"||typeof subject==="string"&&subject.length>180||cohort!==undefined&&cohort!==null&&(!Number.isInteger(cohort)||cohort<0||cohort>99)||visibility!==undefined&&visibility!=="PUBLIC"&&visibility!=="PRIVATE")return NextResponse.json({ok:false,message:"자료 정보가 올바르지 않습니다."},{status:400});
      const boardType=team?TEAM_BOARD[team]:undefined;
      const now=new Date().toISOString();
      await transaction(async client=>{
        await client.query("UPDATE posts SET title=CASE WHEN $2::boolean THEN $3 ELSE title END,content=CASE WHEN $4::boolean THEN $5 ELSE content END,visibility=COALESCE($6,visibility),team=COALESCE($7,team),board_type=COALESCE($8,board_type),sub_kind=CASE WHEN $9::boolean THEN $10 ELSE sub_kind END,subject=CASE WHEN $11::boolean THEN $12 ELSE subject END,cohort=CASE WHEN $13::boolean THEN $14 ELSE cohort END,updated_at=$15 WHERE id=$1 AND deleted_at IS NULL",[id,title!==undefined,title??null,content!==undefined,content??null,visibility??null,team??null,boardType??null,rawSub!==undefined,subKind??null,subject!==undefined,subject??null,cohort!==undefined,cohort??null,now]);
        await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'POST_UPDATED','post',$2,'{}'::jsonb,$3)",[user.id,id,now]);
      });
      const saved=await query("SELECT id,board_type AS \"boardType\",category,visibility,title,content,author_id AS \"authorId\",team,sub_kind AS \"subKind\",subject,cohort,created_at AS \"createdAt\",updated_at AS \"updatedAt\" FROM posts WHERE id=$1 AND deleted_at IS NULL",[id]);
      return NextResponse.json({ok:true,post:saved[0]});
    }
    return NextResponse.json({ ok: true, post: await updatePost({ actor: { id: user.id, role: user.role }, id, payload }) });
  } catch (error) {
    return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 400 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, message: "회원 전용 페이지입니다. 로그인 후 이용해 주세요." }, { status: 401 });
  const { id } = await context.params;
  const target=await getPost(id);
  if(target?.boardType==="MEMBER_NOTICE"&&user.role!=="ADMIN")return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});
  if(target?.boardType==="CASE_STUDY")return NextResponse.json({ok:false,message:"Case Study는 lounge/case-study API를 사용해 주세요."},{status:400});
  try { await deletePost({ actor: { id: user.id, role: user.role }, id }); return NextResponse.json({ ok: true }); }
  catch(error){return NextResponse.json({ok:false,message:(error as Error).message},{status:403});}
}
