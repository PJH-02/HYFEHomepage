import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { query } from "@/lib/db/postgres";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { createAdminAccount } from "@/lib/db/user-repository";

export async function GET(){const actor=await getSessionUser();if(!actor)return NextResponse.json({ok:false,message:"로그인이 필요합니다."},{status:401});if(!hasRoleAtLeast(actor.role,"ADMIN"))return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});const users=await query("SELECT id,login_id AS \"loginId\",name,role,cohort,team,created_at AS \"createdAt\",approved_at AS \"approvedAt\",rejected_at AS \"rejectedAt\",rejection_reason AS \"rejectionReason\" FROM users WHERE deleted_at IS NULL ORDER BY created_at DESC");return NextResponse.json({ok:true,users});}

export async function POST(request:Request){
  const csrf=rejectCrossOriginMutation(request);if(csrf)return csrf;
  const actor=await getSessionUser();if(!actor)return NextResponse.json({ok:false,message:"로그인이 필요합니다."},{status:401});
  if(actor.role!=="ADMIN")return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});
  let body:Record<string,unknown>;
  try{
    const parsed:unknown=await request.json();
    if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return NextResponse.json({ok:false,message:"계정 정보를 확인해 주세요."},{status:400});
    body=parsed as Record<string,unknown>;
  }catch{return NextResponse.json({ok:false,message:"계정 정보를 확인해 주세요."},{status:400});}
  const {loginId,name,password,passwordConfirm}=body;
  if(typeof loginId!=="string"||!/^[A-Za-z0-9]{4,16}$/.test(loginId)||typeof name!=="string"||name.trim().length<2||name.trim().length>40||typeof password!=="string"||password.length<12||password.length>128||typeof passwordConfirm!=="string"||password!==passwordConfirm)return NextResponse.json({ok:false,message:"계정 정보를 확인해 주세요."},{status:400});
  try{
    const user=await createAdminAccount({actorId:actor.id,loginId,name,password});
    return NextResponse.json({ok:true,user:{id:user.id,loginId:user.loginId,name:user.name,role:"ADMIN"}},{status:201});
  }catch(error){const message=(error as Error).message;if(message.includes("already exists"))return NextResponse.json({ok:false,message:"이미 사용 중인 아이디입니다."},{status:409});if(message.includes("forbidden"))return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});return NextResponse.json({ok:false,message:"관리자 계정을 생성하지 못했습니다."},{status:400});}
}
