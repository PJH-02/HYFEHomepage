"use client";

import { useRef, useState } from "react";
import type { CategoryOption } from "@/lib/board-policy/post-categories";
import type { PostVisibility } from "@/lib/db/schema";
import { uploadPostAttachments } from "@/lib/storage/post-attachment-client";
import styles from "./PostEditor.module.css";

const VISIBILITY_OPTIONS: Array<{ value: PostVisibility; label: string }> = [
  { value: "PRIVATE", label: "비공개" },
  { value: "PUBLIC", label: "공개" },
];

const EMPLOYMENT_TYPE_OPTIONS = [
  { value: "intern", label: "인턴" },
  { value: "full", label: "정규직" },
] as const;

const TEAM_OPTIONS = [
  { value: "DERIVATIVES", label: "Derivatives" },
  { value: "QUANT", label: "Quant" },
  { value: "IBD", label: "IBD" },
  { value: "RESEARCH", label: "Research" },
] as const;

const AUTHORED_SUBKIND_OPTIONS: Record<string, readonly CategoryOption[]> = {
  DERIVATIVES: [{ value: "macro", label: "매크로" }, { value: "product", label: "상품" }, { value: "other", label: "기타" }],
  QUANT: [{ value: "AP", label: "AP" }, { value: "MM", label: "MM" }, { value: "FE", label: "FE" }, { value: "other", label: "기타" }],
  IBD: [{ value: "IPO", label: "IPO" }, { value: "M&A", label: "M&A" }, { value: "other", label: "기타" }],
  RESEARCH: [{ value: "industry", label: "산업" }, { value: "corporate", label: "기업" }, { value: "other", label: "기타" }],
};

const SUBKIND_ALIASES: Record<string, string> = {
  corporate: "corporate", company: "corporate", "기업": "corporate",
  industry: "industry", "산업": "industry",
  ipo: "IPO",
  "m&a": "M&A",
  macro: "macro", "매크로": "macro",
  product: "product", "상품": "product",
  ap: "AP", mm: "MM", fe: "FE",
  other: "other", "기타": "other",
};

const SUBKIND_LABELS: Record<string, string> = {
  corporate: "기업", industry: "산업", macro: "매크로", product: "상품",
  IPO: "IPO", "M&A": "M&A", AP: "AP", MM: "MM", FE: "FE", other: "기타",
};

function canonicalSubKind(value: string | null | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  return SUBKIND_ALIASES[trimmed.toLowerCase()] ?? trimmed;
}

function initialTeam(team: string | null | undefined): string {
  const value = (team ?? "RESEARCH").toUpperCase();
  return AUTHORED_SUBKIND_OPTIONS[value] ? value : "RESEARCH";
}

function idFromEndpoint(endpoint: string): string | null {
  const match = /\/(?:posts|interviews)\/([^/?#]+)$/.exec(endpoint);
  return match ? match[1] : null;
}

function editEndpointFor(createEndpoint: string, id: string): string {
  return createEndpoint.startsWith("/api/lounge/interviews") ? `/api/lounge/interviews/${id}` : `/api/posts/${id}`;
}

function detailHrefFor(endpoint: string, id: string): string | null {
  if (endpoint.startsWith("/api/lounge/interviews")) return `/lounge/interviews/${id}`;
  if (endpoint === "/api/reports" || endpoint === "/api/reports/team") return `/reports/${id}`;
  return null;
}

function savedPostId(data: Record<string, unknown>): string | undefined {
  const post = data.post;
  if (post && typeof post === "object" && typeof (post as { id?: unknown }).id === "string") {
    return (post as { id: string }).id;
  }
  return typeof data.id === "string" ? data.id : undefined;
}

async function parseResponse(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // fall through to the truthful non-JSON error below
  }
  throw new Error(`서버 응답을 확인할 수 없습니다. (HTTP ${response.status})`);
}

export function PostEditor({
  endpoint,
  initialTitle = "",
  initialContent = "",
  initialCategory = "",
  initialCompanyType = "",
  initialVisibility = "PRIVATE",
  categoryOptions = [],
  categoryLabel = "분류",
  companyTypeOptions = [],
  allowVisibility = false,
  allowAttachments = true,
  reportMetadata,
  interviewMetadata,
  appearance = "legacy",
  successHref,
  cancelHref,
  subKindLabel = "세부 분류",
  attachmentAccept,
  attachmentHint = "PDF, 이미지, 문서 파일을 업로드할 수 있습니다.",
  contentOptional = false,
  hideContent = false,
}: {
  endpoint: string;
  initialTitle?: string;
  initialContent?: string;
  initialCategory?: string | null;
  initialCompanyType?: string | null;
  initialVisibility?: PostVisibility;
  categoryOptions?: readonly CategoryOption[];
  categoryLabel?: string;
  companyTypeOptions?: readonly CategoryOption[];
  allowVisibility?: boolean;
  allowAttachments?: boolean;
  reportMetadata?: { team?: string | null; subKind?: string | null; subject?: string | null; cohort?: number | null };
  interviewMetadata?: { subject?: string | null; department?: string | null; employmentType?: string | null; cohort?: number | null };
  appearance?: "legacy" | "authored";
  successHref?: string;
  cancelHref?: string;
  subKindLabel?: string;
  attachmentAccept?: string;
  attachmentHint?: string;
  contentOptional?: boolean;
  hideContent?: boolean;
}) {
  const authored = appearance === "authored";
  const [message, setMessage] = useState("");
  const [savedHref, setSavedHref] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [team, setTeam] = useState(() => initialTeam(reportMetadata?.team));
  const [subKind, setSubKind] = useState(() => canonicalSubKind(reportMetadata?.subKind));
  const pendingRef = useRef(false);
  const savedIdRef = useRef<string | null>(null);
  const successPath = successHref && successHref.startsWith("/") && !successHref.startsWith("//") ? successHref : null;

  const groupClass = authored ? "field" : "formGroup";
  const labelClass = authored ? "field__label" : undefined;
  const inputClass = authored ? "field__control" : "field";
  const selectClass = authored ? "field__control" : "select";
  const textareaClass = authored ? "field__control" : "textarea";
  const buttonClass = authored ? "btn btn--primary" : "button";
  const messageClass = authored ? "field__helper" : "formMessage";

  const teamSubKinds = AUTHORED_SUBKIND_OPTIONS[team] ?? [];
  const extraSubKind = subKind && !teamSubKinds.some((option) => option.value === subKind)
    ? { value: subKind, label: SUBKIND_LABELS[subKind] ?? subKind }
    : null;

  // 레포트 작성·수정(디자인 화면): 분류 칸은 2~3개씩 한 줄, 본문은 따로 묶어 보기 좋게 (선규 12/11)
  const reportLayout = authored && Boolean(reportMetadata);

  return (
    <form
      className={authored ? `${styles.form}${reportLayout ? ` ${styles.report}` : ""}` : "authCard formStack"}
      onSubmit={async (event) => {
        event.preventDefault();
        if (pendingRef.current) return;
        pendingRef.current = true;
        setPending(true);
        setMessage("");
        setSavedHref(null);
        let redirecting = false;

        const form = new FormData(event.currentTarget);
        const files = form
          .getAll("attachments")
          .filter((item): item is File => item instanceof File && item.size > 0);

        const endpointId = idFromEndpoint(endpoint);
        const targetId = endpointId ?? savedIdRef.current;
        const targetEndpoint = endpointId ? endpoint : savedIdRef.current ? editEndpointFor(endpoint, savedIdRef.current) : endpoint;
        const method = targetId ? "PATCH" : "POST";

        try {
          const response = await fetch(targetEndpoint, {
            method,
            body: JSON.stringify({
              title: form.get("title"),
              ...(hideContent ? {} : { content: form.get("content") }),
              ...(categoryOptions.length ? { category: form.get("category") } : {}),
              companyType: form.get("companyType"),
              visibility: form.get("visibility"),
              ...(reportMetadata ? {
                team: form.get("team"), subKind: form.get("subKind"), subject: form.get("subject"),
                cohort: form.get("cohort") === "" ? null : Number(form.get("cohort")),
              } : {}),
              ...(interviewMetadata ? {
                subject: form.get("subject"), department: form.get("department"),
                employmentType: form.get("employmentType"),
                cohort: form.get("cohort") === "" ? null : Number(form.get("cohort")),
              } : {}),
            }),
            headers: { "content-type": "application/json" },
          });
          const data = await parseResponse(response);
          if (!response.ok || data.ok !== true) {
            setMessage(typeof data.message === "string" && data.message ? data.message : `저장에 실패했습니다. (HTTP ${response.status})`);
            return;
          }

          const postId = savedPostId(data) ?? targetId ?? undefined;
          if (!targetId && postId) savedIdRef.current = postId;

          if (allowAttachments && files.length) {
            if (!postId) {
              setMessage("게시글은 저장됐지만 첨부파일을 올릴 게시글 ID를 확인하지 못했습니다.");
              return;
            }
            try {
              await uploadPostAttachments(postId, files, setMessage);
            } catch (error) {
              setSavedHref(detailHrefFor(endpoint, postId));
              setMessage(`게시글은 저장됐지만 첨부파일 업로드에 실패했습니다: ${(error as Error).message}`);
              return;
            }
          }
          if (successPath) {
            if (!postId) {
              setMessage("게시글은 저장됐지만 목록으로 이동할 게시글 ID를 확인하지 못했습니다.");
              return;
            }
            redirecting = true;
            window.location.assign(successPath);
            return;
          }
          setMessage("저장되었습니다.");
        } catch (error) {
          setMessage(`저장에 실패했습니다: ${(error as Error).message}`);
        } finally {
          if (!redirecting) {
            pendingRef.current = false;
            setPending(false);
          }
        }
      }}
    >
      {reportLayout ? <p className={styles.sectionTitle} data-f="sec-meta">자료 분류</p> : null}
      {reportMetadata ? <>
        <div className={groupClass} data-f="team">
          <label className={labelClass} htmlFor="team">팀</label>
          {authored ? (
            <select
              id="team"
              className={selectClass}
              name="team"
              value={team}
              onChange={(event) => {
                const next = event.target.value;
                setTeam(next);
                const nextKinds = AUTHORED_SUBKIND_OPTIONS[next] ?? [];
                if (subKind && !nextKinds.some((option) => option.value === subKind)) setSubKind("");
              }}
            >
              {TEAM_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          ) : (
            <select id="team" className={selectClass} name="team" defaultValue={reportMetadata.team ?? "RESEARCH"}>
              {TEAM_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          )}
        </div>
        <div className={groupClass} data-f="subKind">
          <label className={labelClass} htmlFor="subKind">{subKindLabel}</label>
          {authored ? (
            <select
              id="subKind"
              className={selectClass}
              name="subKind"
              value={subKind}
              onChange={(event) => setSubKind(event.target.value)}
            >
              <option value="">미분류</option>
              {teamSubKinds.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              {extraSubKind ? <option value={extraSubKind.value}>{extraSubKind.label}</option> : null}
            </select>
          ) : (
            <input id="subKind" className={inputClass} name="subKind" maxLength={80} defaultValue={reportMetadata.subKind ?? ""} />
          )}
        </div>
        <div className={groupClass} data-f="subject"><label className={labelClass} htmlFor="subject">주제</label><input id="subject" className={inputClass} name="subject" maxLength={160} defaultValue={reportMetadata.subject ?? ""} /></div>
        <div className={groupClass} data-f="cohort"><label className={labelClass} htmlFor="cohort">기수</label><input id="cohort" className={inputClass} name="cohort" type="number" min={0} max={99} step={1} defaultValue={reportMetadata.cohort ?? ""} /></div>
      </> : null}
      {interviewMetadata ? <>
        <div className={groupClass}><label className={labelClass} htmlFor="subject">기업명</label><input id="subject" className={inputClass} name="subject" maxLength={160} defaultValue={interviewMetadata.subject ?? ""} /></div>
        <div className={groupClass}><label className={labelClass} htmlFor="department">부서</label><input id="department" className={inputClass} name="department" maxLength={100} defaultValue={interviewMetadata.department ?? ""} /></div>
        <div className={groupClass}>
          <label className={labelClass} htmlFor="employmentType">전형 유형</label>
          <select id="employmentType" className={selectClass} name="employmentType" defaultValue={interviewMetadata.employmentType ?? ""}>
            <option value="">선택</option>
            {EMPLOYMENT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div className={groupClass}><label className={labelClass} htmlFor="cohort">기수</label><input id="cohort" className={inputClass} name="cohort" type="number" min={0} max={99} step={1} defaultValue={interviewMetadata.cohort ?? ""} /></div>
      </> : null}
      {categoryOptions.length ? (
        <div className={groupClass} data-f="category">
          <label className={labelClass} htmlFor="category">{categoryLabel}</label>
          <select id="category" className={selectClass} name="category" defaultValue={initialCategory ?? ""}>
            {categoryOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {companyTypeOptions.length ? (
        <div className={groupClass} data-f="companyType">
          <label className={labelClass} htmlFor="companyType">회사 유형</label>
          <select id="companyType" className={selectClass} name="companyType" defaultValue={initialCompanyType ?? ""}>
            {companyTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {allowVisibility ? (
        <div className={groupClass} data-f="visibility">
          <label className={labelClass} htmlFor="visibility">공개 범위</label>
          <select id="visibility" className={selectClass} name="visibility" defaultValue={initialVisibility}>
            {VISIBILITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="muted">비공개는 로그인한 학회원에게만, 공개는 누구에게나 목록에 보입니다.</p>
        </div>
      ) : null}
      {reportLayout ? <p className={styles.sectionTitle} data-f="sec-body">{hideContent ? "제목 · 파일" : "본문"}</p> : null}
      <div className={groupClass} data-f="title">
        <label className={labelClass} htmlFor="title">제목</label>
        <input id="title" className={inputClass} name="title" defaultValue={initialTitle} required />
      </div>
      {hideContent ? null : <div className={groupClass} data-f="content">
        <label className={labelClass} htmlFor="content">{contentOptional ? "내용 (선택)" : "내용"}</label>
        <textarea id="content" className={textareaClass} name="content" defaultValue={initialContent} required={!contentOptional} />
      </div>}
      {allowAttachments ? (
        <div className={groupClass} data-f="attachments">
          <label className={labelClass} htmlFor="attachments">첨부파일</label>
          <input id="attachments" className={inputClass} name="attachments" type="file" multiple accept={attachmentAccept} />
          <p className="muted">{attachmentHint}</p>
        </div>
      ) : null}
      <div className={authored || cancelHref ? styles.actions : undefined} data-f="actions">
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? "저장 중..." : "저장"}
        </button>
        {cancelHref ? <a className={authored ? "btn btn--secondary" : "button secondary"} href={cancelHref}>취소</a> : null}
      </div>
      {message ? (
        <p className={messageClass} role="status" aria-live="polite" data-f="message">
          {message}
          {savedHref ? <> <a href={savedHref}>저장된 글 보기</a></> : null}
        </p>
      ) : null}
    </form>
  );
}
