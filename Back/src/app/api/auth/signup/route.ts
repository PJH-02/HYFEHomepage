import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { consumeRateLimit, createApplicant, currentCohort, normalizeEmail, normalizeMemberTeam, signupFieldErrors } from "@/lib/integration/repository";

function safeFailureDetail(error: unknown): string {
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return `db_code=${code}`;
  return `error_class=${error instanceof Error ? error.name : typeof error}`;
}

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request); if (csrf) return csrf;
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return NextResponse.json({ ok: false, message: "요청 형식이 올바르지 않습니다." }, { status: 400 });
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, message: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!await consumeRateLimit(`signup:${ip}`, 5)) return NextResponse.json({ ok: false, message: "요청이 너무 많습니다." }, { status: 429 });
    const fieldErrors = signupFieldErrors(body, await currentCohort());
    const errors = Object.values(fieldErrors);
    if (errors.length) return NextResponse.json({ ok: false, message: "입력 내용을 확인하세요.", errors, fieldErrors }, { status: 400 });
    const application = await createApplicant({ name: body.name as string, loginId: body.loginId as string, passwordHash: hashPassword(body.password as string), email: normalizeEmail(body.email)!, cohort: Number(body.cohort), team: normalizeMemberTeam(body.team)!, publicConsent: body.publicConsent === true });
    return NextResponse.json({ ok: true, message: "가입 신청이 완료되었습니다. 관리자가 승인하면 로그인할 수 있습니다.", application: { id: application.id, loginId: body.loginId, status: "PENDING" } });
  } catch (error) {
    if (typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23505") {
      return NextResponse.json({ ok: false, message: "아이디 또는 이메일이 이미 사용 중입니다." }, { status: 409 });
    }
    console.error("signup: unexpected failure", safeFailureDetail(error));
    return NextResponse.json({ ok: false, message: "가입 신청을 처리하지 못했습니다. 잠시 후 다시 시도하세요." }, { status: 500 });
  }
}
