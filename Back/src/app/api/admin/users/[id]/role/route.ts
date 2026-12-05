import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast, isStoredRole, type Role, type StoredRole } from "@/lib/authorization/roles";
import { changeUserRole } from "@/lib/db/user-repository";
import { readRequestFields } from "@/lib/http/request-body";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const actor = await getSessionUser();
  if (!actor || !hasRoleAtLeast(actor.role, "ADMIN")) return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  let body: Record<string, string>;
  try { body = await readRequestFields(request); }
  catch { return NextResponse.json({ ok: false, message: "요청 형식이 올바르지 않습니다." }, { status: 400 }); }
  const role = body.role as Role;
  if (!isStoredRole(role)) return NextResponse.json({ ok: false, message: "올바르지 않은 role입니다." }, { status: 400 });
  const { id } = await context.params;
  let user;
  try { user = await changeUserRole({ actorId: actor.id, userId: id, role: role as StoredRole }); }
  catch (error) {
    const message = error instanceof Error ? error.message : "role update failed";
    const status = message === "user not found" ? 404 : message.startsWith("forbidden:") ? 403 : ["cannot demote yourself", "cannot remove the last admin"].includes(message) ? 409 : 500;
    if (status === 500) return NextResponse.json({ ok: false, message: "권한을 변경하지 못했습니다." }, { status });
    return NextResponse.json({ ok: false, message: status === 404 ? "회원을 찾을 수 없습니다." : status === 403 ? "관리자 권한이 필요합니다." : "이 권한 변경은 현재 상태에서 처리할 수 없습니다." }, { status });
  }
  if ((request.headers.get("accept") ?? "").includes("text/html")) {
    return NextResponse.redirect(new URL("/admin/users", request.url), 303);
  }
  return NextResponse.json({ ok: true, user: { id: user.id, role: user.role, approvedAt: user.approvedAt } });
}
