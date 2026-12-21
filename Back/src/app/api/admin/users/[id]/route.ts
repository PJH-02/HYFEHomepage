import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { expelMember } from "@/lib/integration/operations";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  if (actor.role !== "ADMIN") {
    return NextResponse.json({ ok: false, message: "관리자만 회원을 강제 탈퇴시킬 수 있습니다." }, { status: 403 });
  }
  const { id } = await context.params;
  try {
    await expelMember(actor.id, id);
    return NextResponse.json({ ok: true, expelledUserId: id });
  } catch (error) {
    const message = (error as Error).message;
    if (message === "user not found") {
      return NextResponse.json({ ok: false, message: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }
    if (message === "cannot expel self") {
      return NextResponse.json({ ok: false, message: "본인 계정은 강제 탈퇴시킬 수 없습니다." }, { status: 400 });
    }
    if (message === "cannot expel admin") {
      return NextResponse.json(
        { ok: false, message: "관리자 계정은 먼저 일반 회원으로 변경한 뒤 강제 탈퇴시킬 수 있습니다." },
        { status: 403 },
      );
    }
    return NextResponse.json({ ok: false, message: "회원 강제 탈퇴를 처리하지 못했습니다." }, { status: 400 });
  }
}
