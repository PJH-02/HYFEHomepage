import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { transaction } from "@/lib/db/postgres";

const SCOPES = ["ALL", "RESEARCH", "IBD", "QUANT", "DERIVATIVES"] as const;

type ValidEvent = {
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  scope: (typeof SCOPES)[number];
  recurrence: "WEEKLY_MON_THU" | null;
};

function validateEvent(raw: unknown): ValidEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const title = typeof item.title === "string" ? item.title.trim() : "";
  const starts = typeof item.startsAt === "string" ? new Date(item.startsAt) : null;
  const ends = item.endsAt == null ? null : typeof item.endsAt === "string" ? new Date(item.endsAt) : new Date(NaN);
  const scope = (typeof item.scope === "string" ? item.scope : "ALL") as (typeof SCOPES)[number];
  const recurrence = item.recurrence == null ? null : item.recurrence;
  if (
    title.length < 2 ||
    title.length > 180 ||
    !starts ||
    !Number.isFinite(starts.getTime()) ||
    (ends && !Number.isFinite(ends.getTime())) ||
    (ends && ends <= starts) ||
    !SCOPES.includes(scope) ||
    (recurrence !== null && recurrence !== "WEEKLY_MON_THU")
  ) {
    return null;
  }
  const description = typeof item.description === "string" && item.description.trim()
    ? item.description.trim().slice(0, 2000)
    : null;
  return {
    title,
    description,
    startsAt: starts.toISOString(),
    endsAt: ends?.toISOString() ?? null,
    scope,
    recurrence,
  };
}

export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!hasRoleAtLeast(actor.role, "ADMIN")) {
    return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  }
  try {
    const body = (await request.json()) as { events?: unknown };
    if (!Array.isArray(body.events) || body.events.length === 0 || body.events.length > 200) {
      return NextResponse.json(
        { ok: false, message: "한 번에 1~200개의 일정을 등록할 수 있습니다." },
        { status: 400 },
      );
    }
    const validated: ValidEvent[] = [];
    for (let index = 0; index < body.events.length; index++) {
      const parsed = validateEvent(body.events[index]);
      if (!parsed) {
        return NextResponse.json(
          { ok: false, message: `${index + 1}번째 행의 일정 정보가 올바르지 않습니다.` },
          { status: 400 },
        );
      }
      validated.push(parsed);
    }
    const now = new Date().toISOString();
    const ids = validated.map(() => randomUUID());
    await transaction(async (client) => {
      for (let index = 0; index < validated.length; index++) {
        const event = validated[index];
        await client.query(
          "INSERT INTO schedule_events(id,title,description,starts_at,ends_at,scope,recurrence,created_by,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)",
          [ids[index], event.title, event.description, event.startsAt, event.endsAt, event.scope, event.recurrence, actor.id, now],
        );
      }
      await client.query(
        "INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'SCHEDULE_CREATED','schedule',$2,$3::jsonb,$4)",
        // audit_logs_action_check에 'SCHEDULE_BULK_CREATED'가 없어 매번 롤백되던 문제 → 허용된 SCHEDULE_CREATED + bulk 표시
        [actor.id, ids[0], JSON.stringify({ bulk: true, count: ids.length }), now],
      );
    });
    return NextResponse.json({ ok: true, count: ids.length, ids }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, message: "일정을 일괄 등록하지 못했습니다." }, { status: 400 });
  }
}
