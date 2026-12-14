import { claimUnlinkedProfile } from "@/lib/integration/profile-claim";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { query, transaction } from "@/lib/db/postgres";
import { normalizeEmail, normalizeCareers, normalizeMemberTeam } from "@/lib/integration/repository";
import { normalizeDepartment, validStudentYear } from "@/lib/integration/profile-fields";

export async function GET() {
  const user = await getSessionUser(); if (!user) return NextResponse.json({ok:false,message:"로그인이 필요합니다."},{status:401});
  const rows = await query("SELECT id,user_id AS \"userId\",name,cohort,team,department,student_year AS \"studentYear\",careers,role_title AS \"roleTitle\",CASE WHEN photo_key IS NOT NULL THEN '/api/profiles/'||id||'/photo'||COALESCE('#fit='||photo_frame,'') ELSE NULL END AS \"photoUrl\",public_consent_at AS \"publicConsentAt\",updated_at AS \"updatedAt\" FROM member_profiles WHERE user_id=$1 AND deleted_at IS NULL",[user.id]);
  const account = await query<{email:string|null;cohort:number|null;team:string|null;profile_completed_at:string|null}>("SELECT email,cohort,team,profile_completed_at FROM users WHERE id=$1",[user.id]);
  const profileCompletedAt=account[0]?.profile_completed_at??null;
  const needsProfileSetup=(user.role==="MEMBER"||user.role==="INTERVIEW_REVIEWER")&&profileCompletedAt===null;
  return NextResponse.json({ok:true,profile:rows[0]??null,email:account[0]?.email??null,cohort:account[0]?.cohort??null,team:account[0]?.team??null,needsProfileSetup,profileCompletedAt});
}
export async function PATCH(request:Request) {
  const csrf=rejectCrossOriginMutation(request); if(csrf)return csrf;
  const user=await getSessionUser(); if(!user)return NextResponse.json({ok:false,message:"로그인이 필요합니다."},{status:401});
  try {
    const body=await request.json() as Record<string,unknown>;
    if(body.completeSetup!==undefined&&typeof body.completeSetup!=="boolean")return NextResponse.json({ok:false,message:"프로필 정보 형식이 올바르지 않습니다."},{status:400});
    if(body.name!==undefined&&typeof body.name!=="string"||body.department!==undefined&&body.department!==null&&typeof body.department!=="string"||body.publicConsent!==undefined&&typeof body.publicConsent!=="boolean"||!validStudentYear(body.studentYear))return NextResponse.json({ok:false,message:"프로필 정보 형식이 올바르지 않습니다."},{status:400});
    const name=typeof body.name==="string"?body.name.trim():undefined;
    const department=normalizeDepartment(body.department);
    if(body.department!==undefined&&department===undefined)return NextResponse.json({ok:false,message:"학과는 120자 이하로 입력해 주세요."},{status:400});
    const careers=body.careers===undefined?undefined:normalizeCareers(body.careers);
    if(body.careers!==undefined&&!careers) return NextResponse.json({ok:false,message:"경력 형식이 올바르지 않습니다."},{status:400});
    const email=body.email===undefined?undefined:(body.email===null||body.email===""?null:normalizeEmail(body.email));
    const team=body.team===undefined?undefined:(body.team===null||body.team===""?null:normalizeMemberTeam(body.team));
    if(body.team!==undefined&&body.team!==null&&body.team!==""&&!team)return NextResponse.json({ok:false,message:"팀이 올바르지 않습니다."},{status:400});
    if(name!==undefined&&(name.length<2||name.length>40))return NextResponse.json({ok:false,message:"이름 형식이 올바르지 않습니다."},{status:400});
    if(body.email!==undefined&&body.email!==null&&body.email!==""&&!email)return NextResponse.json({ok:false,message:"이메일 형식이 올바르지 않습니다."},{status:400});
    const consent=body.publicConsent===true?new Date().toISOString():body.publicConsent===false?null:undefined;
    if(consent&&!hasRoleAtLeast(user.role,"MEMBER"))return NextResponse.json({ok:false,message:"승인된 회원만 공개 프로필을 설정할 수 있습니다."},{status:403});
    const idRows=await query<{id:string;name:string;department:string|null}>("SELECT id,name,department FROM member_profiles WHERE user_id=$1 AND deleted_at IS NULL",[user.id]);
    const currentAccount=await query<{name:string;role:string;cohort:number|null;team:string|null}>("SELECT name,role,cohort,team FROM users WHERE id=$1 AND deleted_at IS NULL",[user.id]);
    let setupName:string|undefined;
    if(body.completeSetup===true){
      if(!["MEMBER","INTERVIEW_REVIEWER","ADMIN"].includes(currentAccount[0]?.role??""))return NextResponse.json({ok:false,message:"승인된 계정만 프로필 설정을 완료할 수 있습니다."},{status:403});
      const effectiveName=(name??idRows[0]?.name??currentAccount[0]?.name??"").trim();
      setupName=effectiveName;
      const effectiveDepartment=department!==undefined?department:idRows[0]?.department??null;
      if(effectiveName.length<2||effectiveName.length>40||/[\u0000-\u001f\u007f<>]/.test(effectiveName)||!effectiveDepartment||effectiveDepartment.length>120||/[\u0000-\u001f\u007f<>]/.test(effectiveDepartment)||!/[가-힣A-Za-z]/.test(effectiveDepartment))return NextResponse.json({ok:false,message:"이름과 학과를 확인해 주세요."},{status:400});
    }
    await transaction(async client=>{
      let accountName=currentAccount[0]?.name??"";
      let accountCohort=currentAccount[0]?.cohort??null;
      let accountTeam=currentAccount[0]?.team??null;
      if(body.completeSetup===true){
        const actor=await client.query<{name:string;role:string;cohort:number|null;team:string|null}>("SELECT name,role,cohort,team FROM users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",[user.id]);
        if(!["MEMBER","INTERVIEW_REVIEWER","ADMIN"].includes(actor.rows[0]?.role??""))throw new Error("forbidden: account is no longer approved");
        accountName=actor.rows[0].name;
        accountCohort=actor.rows[0].cohort;
        accountTeam=actor.rows[0].team;
      }
      await claimUnlinkedProfile((sql,values)=>client.query(sql,values).then(r=>r.rows as Array<Record<string,unknown>>),user.id);   // 관리자가 만든 같은 이름·기수 프로필이 있으면 거기에 연결(중복 생성 방지)
      const existingRows=await client.query<{id:string;deleted_at:string|null}>("SELECT id,deleted_at FROM member_profiles WHERE user_id=$1 FOR UPDATE",[user.id]);
      const existing=existingRows.rows[0];
      const timestamp=new Date().toISOString();
      if(existing&&existing.deleted_at!==null){
        if(body.completeSetup!==true)throw new Error("profile setup must be explicitly completed to restore a deleted profile");
        const restored=await client.query<{id:string}>(`UPDATE member_profiles SET name=$2,cohort=$3,team=$4,department=$5,student_year=$6,careers=$7::jsonb,photo_key=NULL,public_consent_at=$8,role_title=NULL,is_executive=FALSE,executive_cohort=NULL,sort_order=0,updated_by=NULL,deleted_at=NULL,updated_at=$9 WHERE id=$1 AND deleted_at IS NOT NULL RETURNING id`,[existing.id,setupName??accountName,accountCohort,body.team!==undefined?team:accountTeam,department??null,body.studentYear??null,careers?JSON.stringify(careers):"[]",consent??null,timestamp]);
        if(!restored.rows[0])throw new Error("profile restore failed");
      }else if(existing){
        const updated=await client.query<{id:string}>("UPDATE member_profiles SET name=CASE WHEN $2::boolean THEN $3 ELSE name END,department=CASE WHEN $4::boolean THEN $5 ELSE department END,student_year=CASE WHEN $6::boolean THEN $7 ELSE student_year END,careers=COALESCE($8::jsonb,careers),public_consent_at=CASE WHEN $9::boolean IS NULL THEN public_consent_at ELSE $10 END,team=CASE WHEN $12::boolean THEN $13 ELSE team END,updated_at=$11 WHERE id=$1 AND deleted_at IS NULL RETURNING id",[existing.id,name!==undefined||body.completeSetup===true,name??(body.completeSetup===true?setupName:null),department!==undefined,department??null,body.studentYear!==undefined,body.studentYear??null,careers?JSON.stringify(careers):null,consent===undefined?null:consent!==null,consent??null,timestamp,body.team!==undefined,team??null]);
        if(!updated.rows[0])throw new Error("profile update failed");
      }else{
        const inserted=await client.query<{id:string}>("INSERT INTO member_profiles(id,user_id,name,cohort,team,department,student_year,careers,public_consent_at,created_at,updated_at) SELECT gen_random_uuid()::text,id,$2,cohort,CASE WHEN $8::boolean THEN $9 ELSE team END,$3,$4,COALESCE($5::jsonb,'[]'::jsonb),$6,$7,$7 FROM users WHERE id=$1 AND deleted_at IS NULL RETURNING id",[user.id,setupName??name??accountName,department??null,body.studentYear??null,careers?JSON.stringify(careers):null,consent??null,timestamp,body.team!==undefined,team??null]);
        if(!inserted.rows[0])throw new Error("profile insert failed");
      }
      if(name!==undefined) await client.query("UPDATE users SET name=$2,updated_at=$3 WHERE id=$1",[user.id,name,new Date().toISOString()]);
      if(email!==undefined) await client.query("UPDATE users SET email=$2,updated_at=$3 WHERE id=$1",[user.id,email,new Date().toISOString()]);
      if(body.team!==undefined) await client.query("UPDATE users SET team=$2,updated_at=$3 WHERE id=$1",[user.id,team??null,timestamp]);
      await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'PROFILE_UPDATED','profile',$1,'{}'::jsonb,$2)",[user.id,new Date().toISOString()]);
      if(body.completeSetup===true){
        const marked=await client.query<{id:string}>("UPDATE users SET profile_completed_at=COALESCE(profile_completed_at,$2) WHERE id=$1 AND deleted_at IS NULL RETURNING id",[user.id,timestamp]);
        if(!marked.rows[0])throw new Error("profile completion marker failed");
      }
    });
    return NextResponse.json({ok:true,...(body.completeSetup===true?{needsProfileSetup:false}:{})});
  } catch { return NextResponse.json({ok:false,message:"프로필을 저장하지 못했습니다."},{status:400}); }
}
