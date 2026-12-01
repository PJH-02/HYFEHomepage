import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { transaction } from "@/lib/db/postgres";
import { blobAccess, shouldUseBlobStorage } from "@/lib/storage/object-storage";

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}) {
  const csrf=rejectCrossOriginMutation(request); if(csrf)return csrf;
  const actor=await getSessionUser(); if(!actor)return NextResponse.json({ok:false,message:"로그인이 필요합니다."},{status:401});
  if(!hasRoleAtLeast(actor.role,"ADMIN"))return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});
  const {id}=await params; if(!id||id.length>128||/[\/\\\u0000-\u001f]/.test(id))return NextResponse.json({ok:false,message:"리포트를 찾을 수 없습니다."},{status:404});
  const body=await request.json().catch(()=>null) as {visibility?:unknown}|null; if(!body||body.visibility!=="PUBLIC"&&body.visibility!=="PRIVATE")return NextResponse.json({ok:false,message:"공개 범위가 올바르지 않습니다."},{status:400});
  if(body.visibility==="PRIVATE"&&shouldUseBlobStorage()&&blobAccess()!=="private")return NextResponse.json({ok:false,message:"Private reports require private Blob storage."},{status:409});
  try {
    await transaction(async client=>{
      const updated=await client.query("UPDATE posts SET visibility=$2,updated_at=$3 WHERE id=$1 AND board_type IN ('PUBLIC_REPORT','TEAM_IB_OUTPUT','TEAM_RESEARCH_OUTPUT','TEAM_DERIVATIVES_OUTPUT','TEAM_QUANT_OUTPUT') AND COALESCE(category,'') <> 'notice' AND deleted_at IS NULL RETURNING id",[id,body.visibility,new Date().toISOString()]);
      if(!updated.rows.length)throw new Error("not found");
      await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'REPORT_VISIBILITY_CHANGED','post',$2,jsonb_build_object('visibility',$3::text),$4)",[actor.id,id,body.visibility,new Date().toISOString()]);
    });
    return NextResponse.json({ok:true});
  } catch(error) { return NextResponse.json({ok:false,message:(error as Error).message==="not found"?"리포트를 찾을 수 없습니다.":"저장하지 못했습니다."},{status:(error as Error).message==="not found"?404:400}); }
}
