import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { query, transaction } from "@/lib/db/postgres";
import { normalizeEmail, normalizeCareers } from "@/lib/integration/repository";

export async function GET() {
  const user = await getSessionUser(); if (!user) return NextResponse.json({ok:false,message:"로그인이 필요합니다."},{status:401});
  const rows = await query("SELECT id,user_id AS \"userId\",name,cohort,team,department,careers,role_title AS \"roleTitle\",CASE WHEN photo_key IS NOT NULL THEN '/api/profiles/'||id||'/photo' ELSE NULL END AS \"photoUrl\",public_consent_at AS \"publicConsentAt\",updated_at AS \"updatedAt\" FROM member_profiles WHERE user_id=$1 AND deleted_at IS NULL",[user.id]);
  const account = await query<{email:string|null;cohort:number|null;team:string|null}>("SELECT email,cohort,team FROM users WHERE id=$1",[user.id]);
  return NextResponse.json({ok:true,profile:rows[0]??null,email:account[0]?.email??null,cohort:account[0]?.cohort??null,team:account[0]?.team??null});
}
export async function PATCH(request:Request) {
  const csrf=rejectCrossOriginMutation(request); if(csrf)return csrf;
  const user=await getSessionUser(); if(!user)return NextResponse.json({ok:false,message:"로그인이 필요합니다."},{status:401});
  try {
    const body=await request.json() as Record<string,unknown>;
    if(body.name!==undefined&&typeof body.name!=="string"||body.department!==undefined&&body.department!==null&&typeof body.department!=="string"||body.publicConsent!==undefined&&typeof body.publicConsent!=="boolean")return NextResponse.json({ok:false,message:"프로필 정보 형식이 올바르지 않습니다."},{status:400});
    const name=typeof body.name==="string"?body.name.trim():undefined;
    const department=typeof body.department==="string"?body.department.trim():body.department===null?null:undefined;
    if(department!==undefined&&department!==null&&department.length>120)return NextResponse.json({ok:false,message:"학과·학번은 120자 이하로 입력해 주세요."},{status:400});
    const careers=body.careers===undefined?undefined:normalizeCareers(body.careers);
    if(body.careers!==undefined&&!careers) return NextResponse.json({ok:false,message:"경력 형식이 올바르지 않습니다."},{status:400});
    const email=body.email===undefined?undefined:(body.email===null||body.email===""?null:normalizeEmail(body.email));
    if(name!==undefined&&(name.length<2||name.length>40))return NextResponse.json({ok:false,message:"이름 형식이 올바르지 않습니다."},{status:400});
    if(body.email!==undefined&&body.email!==null&&body.email!==""&&!email)return NextResponse.json({ok:false,message:"이메일 형식이 올바르지 않습니다."},{status:400});
    const consent=body.publicConsent===true?new Date().toISOString():body.publicConsent===false?null:undefined;
    if(consent&&!hasRoleAtLeast(user.role,"MEMBER"))return NextResponse.json({ok:false,message:"승인된 회원만 공개 프로필을 설정할 수 있습니다."},{status:403});
    const idRows=await query<{id:string}>("SELECT id FROM member_profiles WHERE user_id=$1 AND deleted_at IS NULL",[user.id]);
    await transaction(async client=>{
      if(idRows[0]) await client.query("UPDATE member_profiles SET name=COALESCE($2,name),department=CASE WHEN $3::boolean THEN $4 ELSE department END,careers=COALESCE($5::jsonb,careers),public_consent_at=CASE WHEN $6::boolean IS NULL THEN public_consent_at ELSE $7 END,updated_at=$8 WHERE id=$1",[idRows[0].id,name??null,department!==undefined,department??null,careers?JSON.stringify(careers):null,consent===undefined?null:consent!==null,consent??null,new Date().toISOString()]);
      else await client.query("INSERT INTO member_profiles(id,user_id,name,cohort,team,department,careers,public_consent_at,created_at,updated_at) SELECT gen_random_uuid()::text,id,COALESCE($2,name),cohort,team,$3,COALESCE($4::jsonb,'[]'::jsonb),$5,$6,$6 FROM users WHERE id=$1",[user.id,name??null,department??null,careers?JSON.stringify(careers):null,consent??null,new Date().toISOString()]);
      if(name!==undefined) await client.query("UPDATE users SET name=$2,updated_at=$3 WHERE id=$1",[user.id,name,new Date().toISOString()]);
      if(email!==undefined) await client.query("UPDATE users SET email=$2,updated_at=$3 WHERE id=$1",[user.id,email,new Date().toISOString()]);
      await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'PROFILE_UPDATED','profile',$1,'{}'::jsonb,$2)",[user.id,new Date().toISOString()]);
    });
    return NextResponse.json({ok:true});
  } catch { return NextResponse.json({ok:false,message:"프로필을 저장하지 못했습니다."},{status:400}); }
}
