"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

type Scope = "ALL" | "DERIVATIVES" | "QUANT" | "IBD" | "RESEARCH";
type ScheduleEvent = {
  id: string;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  scope: Scope;
  recurrence: "WEEKLY_MON_THU" | null;
  sourcePostId: string | null;
};
type Draft = Omit<ScheduleEvent, "id" | "sourcePostId">;
const scopes: Array<{ value: Scope; label: string }> = [
  { value: "ALL", label: "전체" }, { value: "DERIVATIVES", label: "파생" }, { value: "QUANT", label: "퀀트" },
  { value: "IBD", label: "IBD" }, { value: "RESEARCH", label: "리서치" },
];
const blankDraft = (): Draft => ({ title: "", description: "", startsAt: "", endsAt: null, scope: "ALL", recurrence: null });

async function readResponse(response: Response): Promise<Record<string, unknown>> {
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || data.ok === false) throw new Error(typeof data.message === "string" ? data.message : "요청을 처리하지 못했습니다.");
  return data;
}

function toKstInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(date).replace(" ", "T");
}

function toIso(value: string): string {
  return new Date(`${value}:00+09:00`).toISOString();
}

function displayKst(value: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function ScheduleManager({ initialEvents }: { initialEvents: ScheduleEvent[] }) {
  const [events, setEvents] = useState(initialEvents);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  const reload = async () => {
    const data = await readResponse(await fetch("/api/admin/schedule", { cache: "no-store" }));
    setEvents(Array.isArray(data.events) ? data.events as ScheduleEvent[] : []);
  };

  const startEdit = (event: ScheduleEvent) => {
    setSelectedId(event.id);
    setDraft({ title: event.title, description: event.description ?? "", startsAt: toKstInput(event.startsAt), endsAt: toKstInput(event.endsAt), scope: event.scope, recurrence: event.recurrence });
    setMessage("");
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      if (!draft.title.trim() || !draft.startsAt) throw new Error("제목과 시작 시간을 입력해 주세요.");
      const startsAt = toIso(draft.startsAt);
      const endsAt = draft.endsAt ? toIso(draft.endsAt) : null;
      if (endsAt && new Date(endsAt) <= new Date(startsAt)) throw new Error("종료 시간은 시작 시간보다 뒤여야 합니다.");
      const response = await fetch("/api/admin/schedule", {
        method: selectedId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: selectedId, title: draft.title.trim(), description: draft.description?.trim() || null, startsAt, endsAt, scope: draft.scope, recurrence: draft.recurrence }),
      });
      await readResponse(response);
      await reload();
      setMessage("일정을 저장했습니다.");
      setSelectedId(null);
      setDraft(blankDraft());
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const remove = async (id: string) => {
    setPending(true);
    setMessage("");
    try {
      await readResponse(await fetch("/api/admin/schedule", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }));
      await reload();
      if (selectedId === id) { setSelectedId(null); setDraft(blankDraft()); }
      setMessage("일정을 삭제했습니다.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="adminPanels">
      <section className="adminTableCard" aria-labelledby="schedule-list-title">
        <h2 id="schedule-list-title">등록된 일정</h2>
        <div className="boardShell">
          {events.length ? events.map((event) => (
            <article className="featureCard" key={event.id}>
              <span className="tag">{scopes.find((scope) => scope.value === event.scope)?.label ?? event.scope}</span>
              <h3>{event.title}</h3>
              <p>{displayKst(event.startsAt)}{event.endsAt ? ` – ${displayKst(event.endsAt)}` : ""}</p>
              {event.description ? <p>{event.description}</p> : null}
              {event.recurrence ? <p className="muted">매주 월 · 목 반복</p> : null}
              {event.sourcePostId ? <p className="muted"><Link href={`/lounge/case-study/${event.sourcePostId}`}>연결된 Case Study 보기</Link> · 게시글에서 관리</p> : <div className="inlineActions"><button className="button small secondary" type="button" disabled={pending} onClick={() => startEdit(event)}>수정</button><button className="button small danger" type="button" disabled={pending} onClick={() => void remove(event.id)}>삭제</button></div>}
            </article>
          )) : <p className="muted">등록된 일정이 없습니다.</p>}
        </div>
      </section>

      <section className="adminPanel" aria-labelledby="schedule-form-title">
        <h2 id="schedule-form-title">{selectedId ? "일정 수정" : "일정 등록"}</h2>
        <form className="formStack" onSubmit={save}>
          <div className="formGroup"><label htmlFor="schedule-title">제목</label><input id="schedule-title" className="field" minLength={2} maxLength={180} required value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} /></div>
          <div className="formGroup"><label htmlFor="schedule-description">설명</label><textarea id="schedule-description" className="textarea" maxLength={2000} value={draft.description ?? ""} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></div>
          <div className="formGroup"><label htmlFor="schedule-start">시작 시간 (KST)</label><input id="schedule-start" className="field" type="datetime-local" required value={draft.startsAt} onChange={(event) => setDraft((current) => ({ ...current, startsAt: event.target.value }))} /></div>
          <div className="formGroup"><label htmlFor="schedule-end">종료 시간 (KST)</label><input id="schedule-end" className="field" type="datetime-local" value={draft.endsAt ?? ""} onChange={(event) => setDraft((current) => ({ ...current, endsAt: event.target.value || null }))} /></div>
          <div className="formGroup"><label htmlFor="schedule-scope">대상</label><select id="schedule-scope" className="select" value={draft.scope} onChange={(event) => setDraft((current) => ({ ...current, scope: event.target.value as Scope }))}>{scopes.map((scope) => <option key={scope.value} value={scope.value}>{scope.label}</option>)}</select></div>
          <div className="formGroup"><label htmlFor="schedule-recurrence">반복</label><select id="schedule-recurrence" className="select" value={draft.recurrence ?? ""} onChange={(event) => setDraft((current) => ({ ...current, recurrence: event.target.value ? "WEEKLY_MON_THU" : null }))}><option value="">반복 없음</option><option value="WEEKLY_MON_THU">매주 월 · 목 정기 세션</option></select><p className="muted">기존 정기 세션을 복제하지 말고, 필요한 경우에만 반복 일정을 등록하세요.</p></div>
          <div className="inlineActions"><button className="button" type="submit" disabled={pending}>{pending ? "저장 중…" : "저장"}</button>{selectedId ? <button className="button secondary" type="button" disabled={pending} onClick={() => { setSelectedId(null); setDraft(blankDraft()); setMessage(""); }}>취소</button> : null}</div>
          {message ? <p className="formMessage" role="status">{message}</p> : null}
        </form>
      </section>
    </div>
  );
}
