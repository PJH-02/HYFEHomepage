"use client";

import { useEffect, useState, type FormEvent } from "react";

type Career = { org: string; type: "intern" | "full" };
type Profile = {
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
  publicConsentAt: string | null;
};
type Team = "DERIVATIVES" | "QUANT" | "IBD" | "RESEARCH" | "CORP_FINANCE" | "CORP_ANALYSIS" | "DATA_MINING";
const koreanCurrentYear = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()));
type Draft = Omit<Profile, "id" | "userId" | "publicConsentAt"> & { publicConsent: boolean };

const teams: Array<{ value: Team; label: string }> = [
  { value: "DERIVATIVES", label: "파생" },
  { value: "QUANT", label: "퀀트" },
  { value: "IBD", label: "IBD" },
  { value: "RESEARCH", label: "리서치" },
  { value: "CORP_FINANCE", label: "기업금융" },
  { value: "CORP_ANALYSIS", label: "기업분석" },
  { value: "DATA_MINING", label: "데이터마이닝" },
];
const blankDraft = (): Draft => ({
  name: "", cohort: null, executiveCohort: null, team: null, department: "", studentYear: null, careers: [], roleTitle: "", isExecutive: false, sortOrder: 0, publicConsent: false,
});

async function responseData(response: Response): Promise<Record<string, unknown>> {
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || data.ok === false) throw new Error(typeof data.message === "string" ? data.message : "요청을 처리하지 못했습니다.");
  return data;
}

export function ProfileManager({ initialProfiles, initialSelectedId }: { initialProfiles: Profile[]; initialSelectedId?: string | null }) {
  const [profiles, setProfiles] = useState(initialProfiles);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId ?? null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [photo, setPhoto] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const reload = async () => {
    const data = await responseData(await fetch("/api/admin/profiles", { cache: "no-store" }));
    setProfiles(Array.isArray(data.profiles) ? (data.profiles as Profile[]) : []);
  };

  const selectProfile = async (id: string) => {
    setMessage("");
    setPending(true);
    try {
      const data = await responseData(await fetch(`/api/admin/profiles/${id}`, { cache: "no-store" }));
      const profile = data.profile as Profile;
      setSelectedId(profile.id);
      setDraft({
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
      });
      setPhoto(null);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  useEffect(() => {
    if (initialSelectedId && initialProfiles.some((profile) => profile.id === initialSelectedId)) void selectProfile(initialSelectedId);
  }, [initialSelectedId]);

  const updateDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const endpoint = selectedId ? `/api/admin/profiles/${selectedId}` : "/api/admin/profiles";
      const payload = {
        name: draft.name.trim(), cohort: draft.cohort, executiveCohort: draft.executiveCohort, team: draft.team, department: (draft.department ?? "").trim(), studentYear: draft.studentYear,
        careers: draft.careers.filter((career) => career.org.trim()).map((career) => ({ org: career.org.trim(), type: career.type })),
        roleTitle: (draft.roleTitle ?? "").trim(), isExecutive: draft.isExecutive, sortOrder: draft.sortOrder,
        publicConsent: draft.publicConsent,
      };
      const data = await responseData(await fetch(endpoint, {
        method: selectedId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }));
      const savedId = selectedId ?? (typeof data.id === "string" ? data.id : "");
      if (!savedId) throw new Error("프로필은 저장됐지만 ID를 받지 못했습니다.");
      setSelectedId(savedId);
      if (photo) {
        const form = new FormData();
        form.append("photo", photo);
        try {
          await responseData(await fetch(`/api/admin/profiles/${savedId}/photo`, { method: "POST", body: form }));
        } catch (error) {
          await reload();
          throw new Error(`프로필은 저장됐지만 사진 업로드에 실패했습니다: ${(error as Error).message}`);
        }
      }
      setSelectedId(savedId);
      await reload();
      await selectProfile(savedId);
      setMessage("프로필을 저장했습니다.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const removeProfile = async () => {
    if (!selectedId) return;
    setPending(true);
    try {
      await responseData(await fetch(`/api/admin/profiles/${selectedId}`, { method: "DELETE" }));
      await reload();
      setSelectedId(null);
      setDraft(blankDraft());
      setPhoto(null);
      setMessage("프로필을 삭제했습니다.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const removePhoto = async () => {
    if (!selectedId) return;
    setPending(true);
    try {
      await responseData(await fetch(`/api/admin/profiles/${selectedId}/photo`, { method: "DELETE" }));
      setPhoto(null);
      setMessage("프로필 사진을 삭제했습니다.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="adminPanels">
      <section className="adminTableCard" aria-labelledby="profile-list-title">
        <h2 id="profile-list-title">프로필 목록</h2>
        <div className="boardTable">
          <div className="boardRow header"><span>입회 기수</span><span>이름</span><span>팀</span><span>공개 동의</span><span>관리</span></div>
          {profiles.length ? profiles.map((profile) => (
            <div className="boardRow" key={profile.id}>
              <span>{profile.cohort ?? "—"}</span><span className="boardTitle"><strong>{profile.name}</strong></span>
              <span>{teams.find((team) => team.value === profile.team)?.label ?? "미지정"}</span>
              <span>{profile.publicConsentAt ? "동의" : "비공개"}</span>
              <span><button className="button small secondary" type="button" disabled={pending} onClick={() => void selectProfile(profile.id)}>수정</button></span>
            </div>
          )) : <p className="muted">등록된 프로필이 없습니다.</p>}
        </div>
        <button className="button secondary" type="button" disabled={pending} onClick={() => { setSelectedId(null); setDraft(blankDraft()); setPhoto(null); setMessage(""); }}>새 프로필</button>
      </section>

      <section className="adminPanel" aria-labelledby="profile-form-title">
        <h2 id="profile-form-title">{selectedId ? "프로필 수정" : "프로필 등록"}</h2>
        <form className="formStack" onSubmit={save}>
          <div className="formGroup"><label htmlFor="profile-name">이름</label><input id="profile-name" className="field" required minLength={2} maxLength={40} value={draft.name} onChange={(event) => updateDraft("name", event.target.value)} /></div>
          <div className="formGroup"><label htmlFor="profile-cohort">입회 기수</label><input id="profile-cohort" className="field" type="number" min="0" max="99" value={draft.cohort ?? ""} onChange={(event) => updateDraft("cohort", event.target.value === "" ? null : Number(event.target.value))} /></div>
          <div className="formGroup"><label htmlFor="profile-executive-cohort">임원 활동 기수</label><input id="profile-executive-cohort" className="field" type="number" min="0" max="99" value={draft.executiveCohort ?? ""} onChange={(event) => updateDraft("executiveCohort", event.target.value === "" ? null : Number(event.target.value))} /></div>
          <div className="formGroup"><label htmlFor="profile-team">팀</label><select id="profile-team" className="select" value={draft.team ?? ""} onChange={(event) => updateDraft("team", (event.target.value || null) as Team | null)}><option value="">미지정</option>{teams.map((team) => <option key={team.value} value={team.value}>{team.label}</option>)}</select></div>
          <div className="formGroup"><label htmlFor="profile-department">학과</label><input id="profile-department" className="field" maxLength={120} value={draft.department ?? ""} onChange={(event) => updateDraft("department", event.target.value)} /></div>
          <div className="formGroup"><label htmlFor="profile-student-year">입학 연도</label><select id="profile-student-year" className="select" value={draft.studentYear ?? ""} onChange={(event) => updateDraft("studentYear", event.target.value ? Number(event.target.value) : null)}><option value="">선택 안 함</option>{Array.from({ length: koreanCurrentYear - 1949 }, (_, index) => koreanCurrentYear - index).map((year) => <option key={year} value={year}>{String(year).slice(-2)}학번</option>)}</select></div>
          <div className="formGroup"><label htmlFor="profile-role-title">직책</label><input id="profile-role-title" className="field" maxLength={120} value={draft.roleTitle ?? ""} onChange={(event) => updateDraft("roleTitle", event.target.value)} /></div>
          <div className="formGroup"><label htmlFor="profile-sort">표시 순서</label><input id="profile-sort" className="field" type="number" value={draft.sortOrder} onChange={(event) => updateDraft("sortOrder", Number(event.target.value) || 0)} /></div>
          <fieldset className="formGroup"><legend>경력</legend>
            {draft.careers.map((career, index) => <div className="inlineForm" key={`${index}-${career.type}`}>
              <label className="srOnly" htmlFor={`career-org-${index}`}>회사 또는 기관</label><input id={`career-org-${index}`} className="field" value={career.org} maxLength={120} onChange={(event) => updateDraft("careers", draft.careers.map((item, itemIndex) => itemIndex === index ? { ...item, org: event.target.value } : item))} />
              <label className="srOnly" htmlFor={`career-type-${index}`}>경력 유형</label><select id={`career-type-${index}`} className="select compact" value={career.type} onChange={(event) => updateDraft("careers", draft.careers.map((item, itemIndex) => itemIndex === index ? { ...item, type: event.target.value as Career["type"] } : item))}><option value="intern">인턴</option><option value="full">정규직</option></select>
              <button className="button small secondary" type="button" onClick={() => updateDraft("careers", draft.careers.filter((_, itemIndex) => itemIndex !== index))}>삭제</button>
            </div>)}
            <button className="button small secondary" type="button" onClick={() => updateDraft("careers", [...draft.careers, { org: "", type: "intern" }])}>경력 추가</button>
          </fieldset>
          <label className="inlineForm"><input type="checkbox" checked={draft.isExecutive} onChange={(event) => updateDraft("isExecutive", event.target.checked)} /> 임원</label>
          <label className="inlineForm"><input type="checkbox" checked={draft.publicConsent} onChange={(event) => updateDraft("publicConsent", event.target.checked)} /> 공개 프로필 게시 동의</label>
          <div className="formGroup"><label htmlFor="profile-photo">프로필 사진 업로드 또는 교체</label><input id="profile-photo" className="field" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} /></div>
          {selectedId ? <div className="inlineActions"><button className="button small secondary" type="button" disabled={pending} onClick={() => void removePhoto()}>사진 삭제</button><button className="button small danger" type="button" disabled={pending} onClick={() => void removeProfile()}>프로필 삭제</button></div> : null}
          <button className="button" type="submit" disabled={pending}>{pending ? "저장 중…" : "저장"}</button>
          {message ? <p className="formMessage" role="status">{message}</p> : null}
        </form>
      </section>
    </div>
  );
}
