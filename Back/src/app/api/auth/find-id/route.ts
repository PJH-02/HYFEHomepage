import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { query } from "@/lib/db/postgres";
import { consumeRateLimit, normalizeEmail } from "@/lib/integration/repository";
import { sendConfiguredMail } from "@/lib/integration/operations";

const response={ok:true,message:"일치하는 계정이 있으면 아이디를 이메일로 보냈습니다."};
export async function POST(request:Request) {
  const csrf=rejectCrossOriginMutation(request);if(csrf)return csrf;
  const ip=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()??"unknown";
  if(!await consumeRateLimit(`find-id:${ip}`,5))return NextResponse.json({ok:false,message:"요청이 너무 많습니다."},{status:429});
  try {
    const body=await request.json() as {name?:unknown;email?:unknown};const email=normalizeEmail(body.email);
    if(typeof body.name==="string"&&email){
      const rows=await query<{login_id:string}>("SELECT login_id FROM users WHERE lower(name)=lower($1) AND lower(email)=lower($2) AND deleted_at IS NULL LIMIT 1",[body.name.trim().slice(0,80),email]);
      if(rows[0]) await sendConfiguredMail(email,"HYFE account ID",`Your HYFE account ID is: ${rows[0].login_id}`);
    }
  } catch { /* Keep account existence private. */ }
  return NextResponse.json(response);
}
