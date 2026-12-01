import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { completePasswordReset } from "@/lib/integration/operations";

export async function POST(request:Request) {
 const csrf=rejectCrossOriginMutation(request);if(csrf)return csrf;
 try {
  const body=await request.json() as {token?:unknown;password?:unknown;passwordConfirm?:unknown};
  if(typeof body.token!=="string"||body.token.length<32||body.token.length>128)return NextResponse.json({ok:false,message:"재설정 링크가 올바르지 않거나 만료되었습니다."},{status:400});
  if(typeof body.password!=="string"||body.password.length<8||body.password.length>128||!/[A-Za-z]/.test(body.password)||!/[0-9]/.test(body.password)||typeof body.passwordConfirm!=="string"||body.passwordConfirm.length>128||body.password!==body.passwordConfirm)return NextResponse.json({ok:false,message:"비밀번호는 영문과 숫자를 포함해 8-128자여야 하며 확인 값과 일치해야 합니다."},{status:400});
  const success=await completePasswordReset(body.token,body.password);
  return success?NextResponse.json({ok:true}):NextResponse.json({ok:false,message:"재설정 링크가 올바르지 않거나 만료되었습니다."},{status:400});
 } catch { return NextResponse.json({ok:false,message:"비밀번호를 재설정하지 못했습니다."},{status:400}); }
}
