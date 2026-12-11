"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { uploadPostAttachments } from "@/lib/storage/post-attachment-client";
import styles from "@/components/boards/PostEditor.module.css";

export type CaseStudyPresenter = { team: "DERIVATIVES" | "QUANT" | "IBD" | "RESEARCH"; name: string };
export type CaseStudyInitial = {
  id: string;
  title: string;
  content: string;
  eventDate: string | null;
  presenters: CaseStudyPresenter[];
};

const presenters: Array<{ team: CaseStudyPresenter["team"]; label: string }> = [
  { team: "DERIVATIVES", label: "파생" },
  { team: "QUANT", label: "퀀트" },
  { team: "IBD", label: "IBD" },
  { team: "RESEARCH", label: "리서치" },
];

async function readResponse(response: Response): Promise<Record<string, unknown>> {
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || data.ok === false) throw new Error(typeof data.message === "string" ? data.message : "저장에 실패했습니다.");
  return data;
}

export function CaseStudyEditor({ initial }: { initial?: CaseStudyInitial; mode: "create" | "edit" }) {
  const [recordId, setRecordId] = useState(initial?.id ?? null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [eventDate, setEventDate] = useState(initial?.eventDate?.slice(0, 10) ?? "");
  const [presenterNames, setPresenterNames] = useState<Record<string, string>>(
    Object.fromEntries(presenters.map((presenter) => [presenter.team, initial?.presenters.find((item) => item.team === presenter.team)?.name ?? ""])),
  );
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    let redirecting = false;
    setPending(true);
    setMessage("");
    try {
      const endpoint = recordId ? `/api/lounge/case-study/${recordId}` : "/api/lounge/case-study";
      const response = await fetch(endpoint, {
        method: recordId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: title.trim(), eventDate: eventDate || null,
          presenters: presenters.map((presenter) => ({ team: presenter.team, name: presenterNames[presenter.team]?.trim() ?? "" })),
        }),
      });
      const data = await readResponse(response);
      const savedId = recordId ?? (typeof data.id === "string" ? data.id : "");
      if (!savedId) throw new Error("Case Study는 저장됐지만 게시글 ID를 받지 못했습니다.");
      setRecordId(savedId);
      if (files.length) {
        try {
          await uploadPostAttachments(savedId, files, setMessage);
        } catch (error) {
          setMessage(`Case Study는 저장됐지만 첨부파일 업로드에 실패했습니다: ${(error as Error).message}`);
          return;
        }
      }
      redirecting = true;
      window.location.assign(`/lounge/case-study/${savedId}`);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      if (!redirecting) setPending(false);
    }
  };

  // 본 사이트 글쓰기 화면(리포트 업로드)과 같은 서식: 구역 제목 · 6칸 격자 · 점선 첨부 상자 · 오른쪽 아래 저장/취소
  return (
    <form className={`${styles.form} ${styles.report}`} onSubmit={save}>
      <p className={styles.sectionTitle}>행사 정보</p>
      <div className="field" style={{ gridColumn: "span 4" }}><label className="field__label" htmlFor="case-study-title">제목</label><input id="case-study-title" className="field__control" minLength={3} maxLength={180} required value={title} onChange={(event) => setTitle(event.target.value)} /></div>
      <div className="field" style={{ gridColumn: "span 2" }}><label className="field__label" htmlFor="case-study-date">행사 날짜</label><input id="case-study-date" className="field__control" type="date" value={eventDate} onChange={(event) => setEventDate(event.target.value)} /><p className="muted">지정하면 일정에 자동으로 연결됩니다.</p></div>
      <p className={`${styles.sectionTitle} ${styles.sectionGap}`}>발표자</p>
      {presenters.map((presenter) => <div className="field" style={{ gridColumn: "span 3" }} key={presenter.team}><label className="field__label" htmlFor={`presenter-${presenter.team}`}>{presenter.label}</label><input id={`presenter-${presenter.team}`} className="field__control" maxLength={60} required placeholder="발표자 이름" value={presenterNames[presenter.team]} onChange={(event) => setPresenterNames((current) => ({ ...current, [presenter.team]: event.target.value }))} /></div>)}
      <p className={`${styles.sectionTitle} ${styles.sectionGap}`}>발표 자료</p>
      <div className="field" data-f="attachments"><label className="field__label" htmlFor="case-study-attachments">첨부파일</label><input id="case-study-attachments" className="field__control" type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} /><p className="muted">PDF, 이미지, 문서 파일을 첨부할 수 있습니다. 목록에서 바로 받을 수 있게 첫 번째 파일이 연결됩니다.</p></div>
      <div className={styles.actions} data-f="actions"><button className="btn btn--primary" type="submit" disabled={pending}>{pending ? "저장 중…" : "저장"}</button><a className="btn btn--secondary" href={initial ? `/lounge/case-study/${initial.id}` : "/lounge/case-study"}>취소</a></div>
      {message ? <p className="field__helper" role="status" aria-live="polite" data-f="message">{message}</p> : null}
    </form>
  );
}

export function CaseStudyDeleteButton({ id, appearance = "legacy" }: { id: string; appearance?: "legacy" | "authored" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return <div className="inlineActions"><button className={appearance === "authored" ? "btn btn--secondary" : "button small danger"} type="button" disabled={pending} onClick={async () => {
    if (!window.confirm("이 Case Study를 삭제할까요? 연결된 일정도 함께 지워집니다.")) return;
    setPending(true);
    setMessage("");
    try {
      await readResponse(await fetch(`/api/lounge/case-study/${id}`, { method: "DELETE" }));
      if (appearance === "authored") window.location.assign("/lounge/case-study");
      else { router.push("/lounge/case-study"); router.refresh(); }
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  }}>{pending ? "삭제 중…" : "삭제"}</button>{message ? <span className="formMessage" role="status">{message}</span> : null}</div>;
}
