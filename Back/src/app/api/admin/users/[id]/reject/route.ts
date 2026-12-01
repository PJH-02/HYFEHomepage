import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { readRequestFields } from "@/lib/http/request-body";
import { rejectApplicant } from "@/lib/integration/operations";

export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const csrf=rejectCrossOriginMutation(request);if(csrf)return csrf;const actor=await getSessionUser();if(!actor||!hasRoleAtLeast(actor.role,"ADMIN"))return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});
 const {id}=await context.params;try{const body=await readRequestFields(request);const user=await rejectApplicant(actor.id,id,body.reason??null);if((request.headers.get("accept")??"").includes("text/html"))return NextResponse.redirect(new URL("/admin/users",request.url),303);return NextResponse.json({ok:true,user});}catch(e){const message=(e as Error).message,missing=message==="user not found",isAdmin=message==="admin cannot be rejected";return NextResponse.json({ok:false,message:missing?"사용자를 찾을 수 없습니다.":isAdmin?"관리자 계정은 반려할 수 없습니다.":"반려를 처리하지 못했습니다."},{status:missing?404:isAdmin?403:400});}
}
