"use client";

import { useRef, useState } from "react";
import type { CategoryOption } from "@/lib/board-policy/post-categories";
import type { PostVisibility } from "@/lib/db/schema";
import { uploadPostAttachments } from "@/lib/storage/post-attachment-client";

const VISIBILITY_OPTIONS: Array<{ value: PostVisibility; label: string }> = [
  { value: "PRIVATE", label: "비공개" },
  { value: "PUBLIC", label: "공개" },
];

const EMPLOYMENT_TYPE_OPTIONS = [
  { value: "intern", label: "인턴" },
  { value: "full", label: "정규직" },
] as const;

function idFromEndpoint(endpoint: string): string | null {
  const match = /\/(?:posts|interviews)\/([^/?#]+)$/.exec(endpoint);
  return match ? match[1] : null;
}

function editEndpointFor(createEndpoint: string, id: string): string {
  return createEndpoint.startsWith("/api/lounge/interviews") ? `/api/lounge/interviews/${id}` : `/api/posts/${id}`;
}

function detailHrefFor(endpoint: string, id: string): string | null {
  if (endpoint.startsWith("/api/lounge/interviews")) return `/lounge/interviews/${id}`;
  if (endpoint === "/api/reports") return `/reports/${id}`;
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
}) {
  const [message, setMessage] = useState("");
  const [savedHref, setSavedHref] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const savedIdRef = useRef<string | null>(null);

  return (
    <form
      className="authCard formStack"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pendingRef.current) return;
        pendingRef.current = true;
        setPending(true);
        setMessage("");
        setSavedHref(null);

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
              content: form.get("content"),
              category: form.get("category"),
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
          setMessage("저장되었습니다.");
        } catch (error) {
          setMessage(`저장에 실패했습니다: ${(error as Error).message}`);
        } finally {
          pendingRef.current = false;
          setPending(false);
        }
      }}
    >
      {reportMetadata ? <>
        <div className="formGroup">
          <label htmlFor="team">팀</label>
          <select id="team" className="select" name="team" defaultValue={reportMetadata.team ?? "RESEARCH"}>
            <option value="DERIVATIVES">Derivatives</option><option value="QUANT">Quant</option>
            <option value="IBD">IBD</option><option value="RESEARCH">Research</option>
          </select>
        </div>
        <div className="formGroup"><label htmlFor="subKind">세부 분류</label><input id="subKind" className="field" name="subKind" maxLength={80} defaultValue={reportMetadata.subKind ?? ""} /></div>
        <div className="formGroup"><label htmlFor="subject">기업 · 산업 · 주제</label><input id="subject" className="field" name="subject" maxLength={160} defaultValue={reportMetadata.subject ?? ""} /></div>
        <div className="formGroup"><label htmlFor="cohort">기수</label><input id="cohort" className="field" name="cohort" type="number" min={0} max={99} step={1} defaultValue={reportMetadata.cohort ?? ""} /></div>
      </> : null}
      {interviewMetadata ? <>
        <div className="formGroup"><label htmlFor="subject">기업명</label><input id="subject" className="field" name="subject" maxLength={160} defaultValue={interviewMetadata.subject ?? ""} /></div>
        <div className="formGroup"><label htmlFor="department">부서</label><input id="department" className="field" name="department" maxLength={100} defaultValue={interviewMetadata.department ?? ""} /></div>
        <div className="formGroup">
          <label htmlFor="employmentType">전형 유형</label>
          <select id="employmentType" className="select" name="employmentType" defaultValue={interviewMetadata.employmentType ?? ""}>
            <option value="">선택</option>
            {EMPLOYMENT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div className="formGroup"><label htmlFor="cohort">기수</label><input id="cohort" className="field" name="cohort" type="number" min={0} max={99} step={1} defaultValue={interviewMetadata.cohort ?? ""} /></div>
      </> : null}
      {categoryOptions.length ? (
        <div className="formGroup">
          <label htmlFor="category">{categoryLabel}</label>
          <select id="category" className="select" name="category" defaultValue={initialCategory ?? ""}>
            {categoryOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {companyTypeOptions.length ? (
        <div className="formGroup">
          <label htmlFor="companyType">회사 유형</label>
          <select id="companyType" className="select" name="companyType" defaultValue={initialCompanyType ?? ""}>
            {companyTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {allowVisibility ? (
        <div className="formGroup">
          <label htmlFor="visibility">공개 범위</label>
          <select id="visibility" className="select" name="visibility" defaultValue={initialVisibility}>
            {VISIBILITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="muted">비공개는 회원 전용, 공개는 공개 레포트의 시황 탭에도 표시됩니다.</p>
        </div>
      ) : null}
      <div className="formGroup">
        <label htmlFor="title">제목</label>
        <input id="title" className="field" name="title" defaultValue={initialTitle} required />
      </div>
      <div className="formGroup">
        <label htmlFor="content">내용</label>
        <textarea id="content" className="textarea" name="content" defaultValue={initialContent} required />
      </div>
      {allowAttachments ? (
        <div className="formGroup">
          <label htmlFor="attachments">첨부파일</label>
          <input id="attachments" className="field" name="attachments" type="file" multiple />
          <p className="muted">PDF, 이미지, 문서 파일을 업로드할 수 있습니다.</p>
        </div>
      ) : null}
      <button className="button" type="submit" disabled={pending}>
        {pending ? "저장 중..." : "저장"}
      </button>
      {message ? (
        <p className="formMessage">
          {message}
          {savedHref ? <> <a href={savedHref}>저장된 글 보기</a></> : null}
        </p>
      ) : null}
    </form>
  );
}
