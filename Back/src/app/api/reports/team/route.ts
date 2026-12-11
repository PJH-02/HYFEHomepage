import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { transaction } from "@/lib/db/postgres";
import { normalizeTeam, normalizeReportSubKind } from "@/lib/integration/repository";
import { assertNoForbiddenPostFields } from "@/lib/board-policy/validation";

// 회원이 Reports 화면의 「팀 자료 작성」에서 올리는 팀 자료.
// 선택한 팀의 팀 게시판(TEAM_*_OUTPUT)에 저장하고, 팀·세부 분류·주제·기수를 함께 기록해 Reports 목록 필터에 바로 잡히게 한다.
const TEAM_BOARD: Record<string, string> = {
  DERIVATIVES: "TEAM_DERIVATIVES_OUTPUT",
  QUANT: "TEAM_QUANT_OUTPUT",
  IBD: "TEAM_IB_OUTPUT",
  RESEARCH: "TEAM_RESEARCH_OUTPUT",
};

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, message: "회원 전용 페이지입니다. 로그인 후 이용해 주세요." }, { status: 401 });
  if (!hasRoleAtLeast(user.role, "MEMBER")) return NextResponse.json({ ok: false, message: "승인된 회원만 팀 자료를 올릴 수 있습니다." }, { status: 403 });
  try {
    const body = await request.json() as Record<string, unknown>;
    assertNoForbiddenPostFields(body);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const team = normalizeTeam(body.team);
    const boardType = team ? TEAM_BOARD[team] : undefined;
    const visibility = body.visibility === undefined || body.visibility === null || body.visibility === "" ? "PRIVATE" : body.visibility;
    const subKind = normalizeReportSubKind(body.subKind);
    const subject = typeof body.subject === "string" && body.subject.trim() ? body.subject.trim() : null;
    const cohort = body.cohort === undefined || body.cohort === null ? null : body.cohort;
    if (
      title.length < 1 || title.length > 180 || content.length > 100000 || !boardType ||
      !["PUBLIC", "PRIVATE"].includes(String(visibility)) ||
      (body.subKind !== undefined && body.subKind !== null && body.subKind !== "" && !subKind) ||
      (body.subject !== undefined && body.subject !== null && typeof body.subject !== "string") || (subject !== null && subject.length > 180) ||
      (cohort !== null && (!Number.isInteger(cohort) || Number(cohort) < 0 || Number(cohort) > 99))
    ) return NextResponse.json({ ok: false, message: "팀 자료 정보가 올바르지 않습니다." }, { status: 400 });
    const id = randomUUID(), now = new Date().toISOString();
    await transaction(async (client) => {
      await client.query(
        "INSERT INTO posts(id,board_type,category,visibility,title,content,author_id,team,sub_kind,subject,cohort,view_count,download_count,created_at,updated_at) VALUES($1,$2,'session-material',$3,$4,$5,$6,$7,$8,$9,$10,0,0,$11,$11)",
        [id, boardType, visibility, title, content, user.id, team, subKind, subject, cohort, now],
      );
      await client.query(
        "INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'POST_CREATED','post',$2,$3::jsonb,$4)",
        [user.id, id, JSON.stringify({ boardType }), now],
      );
    });
    const post = { id, boardType, category: "session-material", visibility, title, content, authorId: user.id, team, subKind, subject, cohort, viewCount: 0, downloadCount: 0, createdAt: now, updatedAt: now };
    return NextResponse.json({ ok: true, post });
  } catch (error) {
    return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 400 });
  }
}
