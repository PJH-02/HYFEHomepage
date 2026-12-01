import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { consumeRateLimit, normalizeEmail } from "@/lib/integration/repository";
import { createResetRequest, createResetToken, sendConfiguredMail } from "@/lib/integration/operations";

const response={ok:true,message:"일치하는 계정이 있으면 비밀번호 재설정 이메일을 보냈습니다."};
export async function POST(request:Request) {
 const csrf=rejectCrossOriginMutation(request);if(csrf)return csrf;
 const ip=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()??"unknown";
 if(!await consumeRateLimit(`reset:${ip}`,5))return NextResponse.json({ok:false,message:"요청이 너무 많습니다."},{status:429});
 try {
  const body=await request.json() as {loginId?:unknown;email?:unknown};const email=normalizeEmail(body.email);
  if(typeof body.loginId==="string"&&email){const token=createResetToken();const user=await createResetRequest(body.loginId.slice(0,64),email,token);if(user){const base=process.env.APP_BASE_URL?.trim();if(base)await sendConfiguredMail(email,"HYFE password reset",`Reset your password: ${new URL(`/reset-password?token=${encodeURIComponent(token)}`,base).toString()}`);else console.error("Password reset mail link base URL is not configured");}}
 } catch { /* Keep account existence private. */ }
 return NextResponse.json(response);
}
