import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { consumeRateLimit, createApplicant, currentCohort, normalizeEmail, normalizeTeam, validateIntegrationSignup } from "@/lib/integration/repository";

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request); if (csrf) return csrf;
  try {
    const body = await request.json() as Record<string, unknown>;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!await consumeRateLimit(`signup:${ip}`, 5)) return NextResponse.json({ ok: false, message: "요청이 너무 많습니다." }, { status: 429 });
    const errors = validateIntegrationSignup(body, await currentCohort());
    if (errors.length) return NextResponse.json({ ok: false, errors }, { status: 400 });
    await createApplicant({ name: body.name as string, loginId: body.loginId as string, passwordHash: hashPassword(body.password as string), email: normalizeEmail(body.email)!, cohort: Number(body.cohort), team: normalizeTeam(body.team)! });
    return NextResponse.json({ ok: true, message: "가입 신청이 완료되었습니다. 관리자 승인 후 이용 가능합니다." });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") return NextResponse.json({ ok: false, message: "아이디 또는 이메일이 이미 사용 중입니다." }, { status: 409 });
    return NextResponse.json({ ok: false, message: "가입 신청을 처리하지 못했습니다." }, { status: 400 });
  }
}
