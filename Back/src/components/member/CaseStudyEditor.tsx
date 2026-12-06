"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { uploadPostAttachments } from "@/lib/storage/post-attachment-client";

export type CaseStudyPresenter = { team: "DERIVATIVES" | "QUANT" | "IBD" | "RESEARCH"; name: string };
export type CaseStudyInitial = {
  id: string;
  title: string;
  content: string;
  category: string;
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
  const router = useRouter();
  const [recordId, setRecordId] = useState(initial?.id ?? null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [category, setCategory] = useState(initial?.category ?? "");
  const [eventDate, setEventDate] = useState(initial?.eventDate?.slice(0, 10) ?? "");
  const [presenterNames, setPresenterNames] = useState<Record<string, string>>(
    Object.fromEntries(presenters.map((presenter) => [presenter.team, initial?.presenters.find((item) => item.team === presenter.team)?.name ?? ""])),
  );
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const endpoint = recordId ? `/api/lounge/case-study/${recordId}` : "/api/lounge/case-study";
      const response = await fetch(endpoint, {
        method: recordId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: title.trim(), content: content.trim(), category: category.trim(), eventDate: eventDate || null,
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
      router.push(`/lounge/case-study/${savedId}`);
      router.refresh();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <form className="authCard formStack" onSubmit={save}>
      <div className="formGroup"><label htmlFor="case-study-title">제목</label><input id="case-study-title" className="field" minLength={3} maxLength={180} required value={title} onChange={(event) => setTitle(event.target.value)} /></div>
      <div className="formGroup"><label htmlFor="case-study-category">분류</label><input id="case-study-category" className="field" maxLength={80} required value={category} onChange={(event) => setCategory(event.target.value)} /></div>
      <div className="formGroup"><label htmlFor="case-study-date">행사 날짜</label><input id="case-study-date" className="field" type="date" value={eventDate} onChange={(event) => setEventDate(event.target.value)} /><p className="muted">행사 날짜를 지정하면 일정에 자동으로 연결됩니다.</p></div>
      <fieldset className="formGroup"><legend>발표자</legend>
        {presenters.map((presenter) => <div className="formGroup" key={presenter.team}><label htmlFor={`presenter-${presenter.team}`}>{presenter.label} 발표자</label><input id={`presenter-${presenter.team}`} className="field" maxLength={60} required value={presenterNames[presenter.team]} onChange={(event) => setPresenterNames((current) => ({ ...current, [presenter.team]: event.target.value }))} /></div>)}
      </fieldset>
      <div className="formGroup"><label htmlFor="case-study-content">내용</label><textarea id="case-study-content" className="textarea" minLength={1} maxLength={100000} required value={content} onChange={(event) => setContent(event.target.value)} /></div>
      <div className="formGroup"><label htmlFor="case-study-attachments">첨부파일</label><input id="case-study-attachments" className="field" type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} /><p className="muted">PDF, 이미지, 문서 파일을 첨부할 수 있습니다.</p></div>
      <div className="inlineActions"><button className="button" type="submit" disabled={pending}>{pending ? "저장 중…" : "저장"}<span className="srOnly">Case Study</span></button><Link className="button secondary" href={initial ? `/lounge/case-study/${initial.id}` : "/lounge/case-study"}>취소</Link></div>
      {message ? <p className="formMessage" role="status">{message}</p> : null}
    </form>
  );
}

export function CaseStudyDeleteButton({ id, appearance = "legacy" }: { id: string; appearance?: "legacy" | "authored" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return <div className="inlineActions"><button className={appearance === "authored" ? "btn btn--secondary" : "button small danger"} type="button" disabled={pending} onClick={async () => {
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
