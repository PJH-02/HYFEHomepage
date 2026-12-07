"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import styles from "./AdminProfileManager.module.css";

type Career = { org: string; type: "intern" | "full" };
type Team = "DERIVATIVES" | "QUANT" | "IBD" | "RESEARCH";

export type AdminProfileItem = {
  id: string;
  userId: string | null;
  name: string;
  cohort: number | null;
  team: Team | null;
  department: string | null;
  studentYear: number | null;
  careers: Career[];
  roleTitle: string | null;
  isExecutive: boolean;
  executiveCohort: number | null;
  sortOrder: number;
  photoUrl: string | null;
  publicConsentAt: string | null;
};

type Draft = Omit<AdminProfileItem, "id" | "userId" | "publicConsentAt" | "photoUrl"> & {
  publicConsent: boolean;
};

const TEAM_OPTIONS: Array<{ value: Team; label: string }> = [
  { value: "DERIVATIVES", label: "Derivatives (파생)" },
  { value: "QUANT", label: "Quant (퀀트)" },
  { value: "IBD", label: "IBD" },
  { value: "RESEARCH", label: "Research (리서치)" },
];

const TEAM_SHORT: Record<Team, string> = {
  DERIVATIVES: "파생",
  QUANT: "퀀트",
  IBD: "IBD",
  RESEARCH: "리서치",
};

const koreanCurrentYear = Number(
  new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()),
);

const blankDraft = (): Draft => ({
  name: "",
  cohort: null,
  executiveCohort: null,
  team: null,
  department: "",
  studentYear: null,
  careers: [],
  roleTitle: "",
  isExecutive: false,
  sortOrder: 0,
  publicConsent: false,
});

function toDraft(profile: AdminProfileItem): Draft {
  return {
    name: profile.name,
    cohort: profile.cohort,
    executiveCohort: profile.executiveCohort,
    team: profile.team,
    department: profile.department ?? "",
    studentYear: profile.studentYear ?? null,
    careers: Array.isArray(profile.careers) ? profile.careers : [],
    roleTitle: profile.roleTitle ?? "",
    isExecutive: profile.isExecutive,
    sortOrder: profile.sortOrder,
    publicConsent: Boolean(profile.publicConsentAt),
  };
}

async function responseData(response: Response): Promise<Record<string, unknown>> {
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || data.ok === false) {
    throw new Error(typeof data.message === "string" ? data.message : "요청을 처리하지 못했습니다.");
  }
  return data;
}

export function AdminProfileManager({
  initialProfiles,
  initialSelectedId,
}: {
  initialProfiles: AdminProfileItem[];
  initialSelectedId?: string | null;
}) {
  const initialTarget = useMemo(() => {
    if (initialSelectedId) {
      return initialProfiles.find((item) => item.id === initialSelectedId) ?? null;
    }
    return initialProfiles[0] ?? null;
  }, [initialProfiles, initialSelectedId]);

  const [profiles, setProfiles] = useState<AdminProfileItem[]>(initialProfiles);
  const [selectedId, setSelectedId] = useState<string | null>(initialTarget?.id ?? null);
  const [draft, setDraft] = useState<Draft>(() => (initialTarget ? toDraft(initialTarget) : blankDraft()));
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(initialTarget?.photoUrl ?? null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!photo) {
      setPhotoPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const reload = async () => {
    const data = await responseData(await fetch("/api/admin/profiles", { cache: "no-store" }));
    setProfiles(Array.isArray(data.profiles) ? (data.profiles as AdminProfileItem[]) : []);
  };

  const selectProfile = async (id: string) => {
    setMessage("");
    setIsError(false);
    setPending(true);
    try {
      const data = await responseData(await fetch(`/api/admin/profiles/${encodeURIComponent(id)}`, { cache: "no-store" }));
      const profile = data.profile as AdminProfileItem;
      setSelectedId(profile.id);
      setDraft(toDraft(profile));
      setExistingPhotoUrl(profile.photoUrl ?? null);
      setPhoto(null);
    } catch (error) {
      setIsError(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const startNew = () => {
    setSelectedId(null);
    setDraft(blankDraft());
    setExistingPhotoUrl(null);
    setPhoto(null);
    setMessage("");
    setIsError(false);
  };

  const updateDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      const endpoint = selectedId ? `/api/admin/profiles/${encodeURIComponent(selectedId)}` : "/api/admin/profiles";
      const payload = {
        name: draft.name.trim(),
        cohort: draft.cohort,
        executiveCohort: draft.executiveCohort,
        team: draft.team,
        department: (draft.department ?? "").trim(),
        studentYear: draft.studentYear,
        careers: draft.careers.filter((career) => career.org.trim()).map((career) => ({ org: career.org.trim(), type: career.type })),
        roleTitle: (draft.roleTitle ?? "").trim(),
        isExecutive: draft.isExecutive,
        sortOrder: draft.sortOrder,
        publicConsent: draft.publicConsent,
      };
      const data = await responseData(
        await fetch(endpoint, {
          method: selectedId ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        }),
      );
      const savedId = selectedId ?? (typeof data.id === "string" ? data.id : "");
      if (!savedId) throw new Error("프로필은 저장됐지만 ID를 받지 못했습니다.");
      if (photo) {
        const form = new FormData();
        form.append("photo", photo);
        try {
          await responseData(await fetch(`/api/admin/profiles/${encodeURIComponent(savedId)}/photo`, { method: "POST", body: form }));
        } catch (error) {
          await reload();
          throw new Error(`프로필은 저장됐지만 사진 업로드에 실패했습니다: ${(error as Error).message}`);
        }
      }
      await reload();
      await selectProfile(savedId);
      setIsError(false);
      setMessage("저장되었습니다.");
    } catch (error) {
      setIsError(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const removeProfile = async () => {
    if (!selectedId) return;
    if (!window.confirm(`"${draft.name || "선택한"}" 프로필을 삭제할까요?`)) return;
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      await responseData(await fetch(`/api/admin/profiles/${encodeURIComponent(selectedId)}`, { method: "DELETE" }));
      await reload();
      startNew();
      setMessage("프로필을 삭제했습니다.");
    } catch (error) {
      setIsError(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const removePhoto = async () => {
    if (!selectedId) return;
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      await responseData(await fetch(`/api/admin/profiles/${encodeURIComponent(selectedId)}/photo`, { method: "DELETE" }));
      setPhoto(null);
      setExistingPhotoUrl(null);
      await reload();
      setMessage("프로필 사진을 삭제했습니다.");
    } catch (error) {
      setIsError(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const previewPhoto = photoPreviewUrl || existingPhotoUrl || "";
  const fullCareers = draft.careers.filter((item) => item.type === "full" && item.org.trim());
  const internCareers = draft.careers.filter((item) => item.type === "intern" && item.org.trim());
  const deptLabel = [draft.department?.trim() || "", draft.studentYear ? `${String(draft.studentYear).slice(-2)}학번` : ""]
    .filter(Boolean)
    .join(" · ");
  const roleLabel = draft.roleTitle?.trim() || (draft.team ? TEAM_SHORT[draft.team] : "");

  return (
    <section className="block" aria-label="관리자 학회원 정보 수정">
      <div className="container">
        <div className={styles.toolbar}>
          <div className={`field ${styles.selectorWrap}`}>
            <label className="field__label" htmlFor="adminWho">수정할 학회원 ({profiles.length}명)</label>
            <div className="field__wrap">
              <select
                id="adminWho"
                className="field__control"
                value={selectedId ?? ""}
                disabled={pending}
                onChange={(event) => {
                  const nextId = event.target.value;
                  if (nextId) void selectProfile(nextId);
                  else startNew();
                }}
              >
                <option value="">+ 새 프로필 직접 등록</option>
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.cohort != null ? `${profile.cohort}기 ` : ""}
                    {profile.name}
                    {profile.team ? ` (${TEAM_SHORT[profile.team]})` : ""}
                    {profile.publicConsentAt ? "" : " · 비공개"}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.toolbarActions}>
            <button className="btn btn--secondary btn--s" type="button" disabled={pending} onClick={startNew}>
              + 새 프로필
            </button>
            <Link className="btn btn--secondary btn--s" href="/member">
              Member 목록
            </Link>
          </div>
        </div>
      </div>

      <div className="container edit">
        <aside className="edit__preview">
          <p className="edit__k">미리보기</p>
          <ul className="people people--one">
            <li className="person">
              <div className="person__photo">
                {previewPhoto ? (
                  <img src={previewPhoto} alt="" />
                ) : (
                  <svg viewBox="0 0 100 110" aria-hidden="true">
                    <circle cx="50" cy="38" r="22" />
                    <path d="M8 110c4-26 22-40 42-40s38 14 42 40z" />
                  </svg>
                )}
              </div>
              <div className="person__info">
                <p className="person__name">{draft.name.trim() || "이름"}</p>
                <p className="person__gen">{draft.cohort == null ? "기수 미등록" : `${draft.cohort}기`}</p>
                <p className="person__role">{roleLabel}</p>
                <p className="person__dept">{deptLabel || "학과 · 학번"}</p>
                {fullCareers.length || internCareers.length ? (
                  <div className="person__careers">
                    {fullCareers.length ? (
                      <>
                        <p className="pc__k">정규직</p>
                        <ul>
                          {fullCareers.map((item, idx) => (
                            <li key={`full-${idx}`}>{item.org}</li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                    {internCareers.length ? (
                      <>
                        <p className="pc__k">인턴</p>
                        <ul>
                          {internCareers.map((item, idx) => (
                            <li key={`intern-${idx}`}>{item.org}</li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </li>
          </ul>
          <p className="edit__note">관리자 계정: 모든 학회원의 기수 · 역할 · 공개 여부를 수정할 수 있습니다.</p>
        </aside>

        <form className="edit__form" onSubmit={save} noValidate>
          <div className="edit__row">
            <div className="field">
              <label className="field__label" htmlFor="apPhoto">증명사진</label>
              <div className="field__wrap" style={{ padding: "var(--sp-3)" }}>
                <input
                  className="field__control"
                  type="file"
                  id="apPhoto"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
                />
              </div>
              <div className={styles.photoActions}>
                <p className="field__helper">같은 배경 · 3:4 비율이면 카드가 가장 깔끔합니다.</p>
                {selectedId && existingPhotoUrl ? (
                  <button className="btn btn--secondary btn--s" type="button" disabled={pending} onClick={() => void removePhoto()}>
                    사진 삭제
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="edit__row edit__row--2">
            <div className="field">
              <label className="field__label" htmlFor="apName">이름</label>
              <div className="field__wrap">
                <input
                  className="field__control"
                  id="apName"
                  required
                  minLength={2}
                  maxLength={40}
                  value={draft.name}
                  onChange={(event) => updateDraft("name", event.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="apCohort">입회 기수</label>
              <div className="field__wrap">
                <input
                  className="field__control"
                  type="number"
                  id="apCohort"
                  min={0}
                  max={99}
                  value={draft.cohort ?? ""}
                  onChange={(event) => updateDraft("cohort", event.target.value === "" ? null : Number(event.target.value))}
                />
              </div>
            </div>
          </div>

          <div className="edit__row edit__row--2">
            <div className="field">
              <label className="field__label" htmlFor="apTeam">팀</label>
              <div className="field__wrap">
                <select
                  className="field__control"
                  id="apTeam"
                  value={draft.team ?? ""}
                  onChange={(event) => updateDraft("team", (event.target.value || null) as Team | null)}
                >
                  <option value="">미지정</option>
                  {TEAM_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="apRoleTitle">역할 · 직책</label>
              <div className="field__wrap">
                <input
                  className="field__control"
                  id="apRoleTitle"
                  maxLength={120}
                  placeholder="예: 회장, 리서치 팀장"
                  value={draft.roleTitle ?? ""}
                  onChange={(event) => updateDraft("roleTitle", event.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="edit__row edit__row--2">
            <div className="field">
              <label className="field__label" htmlFor="apDepartment">학과</label>
              <div className="field__wrap">
                <input
                  className="field__control"
                  id="apDepartment"
                  maxLength={120}
                  placeholder="예: 경영학부"
                  value={draft.department ?? ""}
                  onChange={(event) => updateDraft("department", event.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="apStudentYear">학번</label>
              <div className="field__wrap">
                <select
                  className="field__control"
                  id="apStudentYear"
                  value={draft.studentYear ?? ""}
                  onChange={(event) => updateDraft("studentYear", event.target.value ? Number(event.target.value) : null)}
                >
                  <option value="">선택 안 함</option>
                  {Array.from({ length: koreanCurrentYear - 1949 }, (_, index) => koreanCurrentYear - index).map((year) => (
                    <option key={year} value={year}>
                      {String(year).slice(-2)}학번
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="edit__row edit__row--2">
            <div className="field">
              <label className="field__label" htmlFor="apExecCohort">임원 활동 기수</label>
              <div className="field__wrap">
                <input
                  className="field__control"
                  type="number"
                  id="apExecCohort"
                  min={0}
                  max={99}
                  value={draft.executiveCohort ?? ""}
                  onChange={(event) => updateDraft("executiveCohort", event.target.value === "" ? null : Number(event.target.value))}
                />
              </div>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="apSortOrder">표시 순서</label>
              <div className="field__wrap">
                <input
                  className="field__control"
                  type="number"
                  id="apSortOrder"
                  value={draft.sortOrder}
                  onChange={(event) => updateDraft("sortOrder", Number(event.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          <fieldset className="edit__careers">
            <legend className="field__label">
              경력 <span className="edit__hint">기관 · 부서와 구분</span>
            </legend>
            <div>
              {draft.careers.map((career, index) => (
                <div className="career-row" key={`${index}-${career.type}`} style={{ marginBottom: "var(--sp-2)" }}>
                  <input
                    className="field__control"
                    value={career.org}
                    maxLength={120}
                    placeholder="예: 한국투자파트너스 투자지원실"
                    aria-label="기관 · 부서"
                    onChange={(event) =>
                      updateDraft(
                        "careers",
                        draft.careers.map((item, itemIndex) => (itemIndex === index ? { ...item, org: event.target.value } : item)),
                      )
                    }
                  />
                  <select
                    className="field__control"
                    aria-label="구분"
                    value={career.type}
                    onChange={(event) =>
                      updateDraft(
                        "careers",
                        draft.careers.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, type: event.target.value as Career["type"] } : item,
                        ),
                      )
                    }
                  >
                    <option value="intern">인턴</option>
                    <option value="full">정규직</option>
                  </select>
                  <button
                    type="button"
                    aria-label="이 경력 삭제"
                    onClick={() => updateDraft("careers", draft.careers.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button
              className="btn btn--secondary btn--s"
              type="button"
              onClick={() => updateDraft("careers", [...draft.careers, { org: "", type: "intern" }])}
            >
              <span className="btn__label">+ 경력 추가</span>
            </button>
          </fieldset>

          <div className={styles.checks}>
            <label className="check">
              <input
                type="checkbox"
                checked={draft.isExecutive}
                onChange={(event) => updateDraft("isExecutive", event.target.checked)}
              />
              <span className="check__box">
                <svg viewBox="0 0 16 16">
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                </svg>
              </span>
              임원진으로 표시
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={draft.publicConsent}
                onChange={(event) => updateDraft("publicConsent", event.target.checked)}
              />
              <span className="check__box">
                <svg viewBox="0 0 16 16">
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                </svg>
              </span>
              이름 · 사진 · 경력을 홈페이지에 공개하는 데 동의합니다
            </label>
          </div>

          <div className="edit__actions">
            <button className="btn btn--primary" type="submit" disabled={pending}>
              {pending ? "저장 중…" : "저장하기"}
            </button>
            {selectedId ? (
              <button
                className={`btn btn--secondary ${styles.dangerBtn}`}
                type="button"
                disabled={pending}
                onClick={() => void removeProfile()}
              >
                프로필 삭제
              </button>
            ) : null}
            <Link className="btn btn--secondary" href="/member">
              취소
            </Link>
          </div>

          {message ? (
            <p className={`edit__saved${isError ? " is-error" : ""}`} role="status">
              {message}
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}
