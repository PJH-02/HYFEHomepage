import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { createPost, listPosts } from "@/lib/db/post-repository";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, message: "회원 전용 페이지입니다. 로그인 후 이용해 주세요." }, { status: 401 });
  if (!hasRoleAtLeast(user.role, "INTERVIEW_REVIEWER")) return NextResponse.json({ ok: false, message: "면접 후기 이용 권한이 필요합니다." }, { status: 403 });
  const url = new URL(request.url);
  return NextResponse.json({
    ok: true,
    posts: await listPosts("INTERVIEW_REVIEW", {
      category: url.searchParams.get("category"),
      companyType: url.searchParams.get("companyType"),
      q: url.searchParams.get("q"),
    }),
  });
}

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, message: "회원 전용 페이지입니다. 로그인 후 이용해 주세요." }, { status: 401 });
  if (!hasRoleAtLeast(user.role, "INTERVIEW_REVIEWER")) return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  try {
    const post = await createPost({ actor: { id: user.id, role: user.role }, boardType: "INTERVIEW_REVIEW", payload: await request.json() });
    return NextResponse.json({ ok: true, post });
  } catch (error) {
    return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 400 });
  }
}
