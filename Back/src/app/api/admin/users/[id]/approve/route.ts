import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { approveApplicant } from "@/lib/integration/operations";

export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const csrf=rejectCrossOriginMutation(request);if(csrf)return csrf;const actor=await getSessionUser();if(!actor||!hasRoleAtLeast(actor.role,"ADMIN"))return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});
 const {id}=await context.params;try{const user=await approveApplicant(actor.id,id);if((request.headers.get("accept")??"").includes("text/html"))return NextResponse.redirect(new URL("/admin/users",request.url),303);return NextResponse.json({ok:true,user});}catch(e){const missing=(e as Error).message==="user not found";return NextResponse.json({ok:false,message:missing?"사용자를 찾을 수 없습니다.":"승인을 처리하지 못했습니다."},{status:missing?404:400});}
}
