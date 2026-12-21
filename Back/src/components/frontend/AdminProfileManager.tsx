"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import styles from "./AdminProfileManager.module.css";

export type Career = { org: string; type: "intern" | "full" };

// 증명사진 위치 보정: s 확대(1~1.5), x·y 확대로 생긴 여유 안의 위치(0~1). 값이 없으면 화면이 어깨선을 재서 자동으로 맞춘다.
type PhotoFrame = { s: number; x: number; y: number };
const clampNum = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
function parseFrame(url: string | null): PhotoFrame | null {
  const m = (url ?? "").match(/#fit=([\d.]+),([\d.]+),([\d.]+)$/);
  return m ? { s: clampNum(Number(m[1]), 1, 1.5), x: clampNum(Number(m[2]), 0, 1), y: clampNum(Number(m[3]), 0, 1) } : null;
}
function frameStyle(f: PhotoFrame) {
  return { transformOrigin: "0 0", transform: `translate(${(-(f.s - 1) * f.x * 100).toFixed(2)}%, ${(-(f.s - 1) * f.y * 100).toFixed(2)}%) scale(${f.s})` };
}
// 자동 맞춤이 img에 넣은 transform을 슬라이더 값으로 바꿈
function readAutoFrame(img: HTMLImageElement | null): PhotoFrame {
  const m = (img?.style.transform ?? "").match(/translate\((-?[\d.]+)%, (-?[\d.]+)%\) scale\(([\d.]+)\)/);
  if (!m) return { s: 1, x: 0.5, y: 0 };
  const s = clampNum(Number(m[3]), 1, 1.5), room = s - 1;
  return room > 0.001 ? { s, x: clampNum(-Number(m[1]) / 100 / room, 0, 1), y: clampNum(-Number(m[2]) / 100 / room, 0, 1) } : { s: 1, x: 0.5, y: 0 };
}
export type Team = "DERIVATIVES" | "QUANT" | "IBD" | "RESEARCH" | "CORP_FINANCE" | "CORP_ANALYSIS" | "DATA_MINING";
export type UserRole = "PENDING_USER" | "MEMBER" | "INTERVIEW_REVIEWER" | "ADMIN";

export type AdminMemberEntry = {
  key: string;
  userId: string | null;
  loginId: string | null;
  role: UserRole | null;
  rejectedAt: string | null;
  profileId: string | null;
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

export type ExecutiveEntry = { cohort: number; role: string };

type Draft = {
  name: string;
  cohort: number | null;
  team: Team | null;
  department: string;
  studentYear: number | null;
  careers: Career[];
  executiveEntries: ExecutiveEntry[];
  sortOrder: number;
  publicConsent: boolean;
};

const TEAM_OPTIONS: Array<{ value: Team; label: string; short: string; color: string }> = [
  { value: "DERIVATIVES", label: "Derivatives (파생)", short: "Derivatives", color: "#0E4A84" },
  { value: "QUANT", label: "Quant (퀀트)", short: "Quant", color: "#1F7A6B" },
  { value: "IBD", label: "IBD", short: "IBD", color: "#B4661F" },
  { value: "RESEARCH", label: "Research (리서치)", short: "Research", color: "#8E3B52" },
  { value: "CORP_FINANCE", label: "기업금융 (예전 팀)", short: "기업금융", color: "#5A6270" },
  { value: "CORP_ANALYSIS", label: "기업분석", short: "기업분석", color: "#4C6B8A" },
  { value: "DATA_MINING", label: "데이터마이닝", short: "데이터마이닝", color: "#5B5EA6" },
];

const TEAM_SHORT: Record<Team, string> = {
  DERIVATIVES: "파생",
  QUANT: "퀀트",
  IBD: "IBD",
  RESEARCH: "리서치",
  CORP_FINANCE: "기업금융",
  CORP_ANALYSIS: "기업분석",
  DATA_MINING: "데이터마이닝",
};

const ROLE_LABELS: Record<UserRole, string> = {
  PENDING_USER: "승인 대기",
  MEMBER: "일반회원",
  INTERVIEW_REVIEWER: "면접 후기 허가",
  ADMIN: "관리자",
};

const EXECUTIVE_ROLES = ["회장", "부회장", "파생팀장", "퀀트팀장", "IB팀장", "리서치팀장"] as const;

const koreanCurrentYear = Number(
  new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()),
);

function parseExecutiveEntries(roleTitle: string | null, fallbackCohort: number | null): ExecutiveEntry[] {
  const raw = (roleTitle ?? "").trim();
  if (!raw) return [];
  const entries: ExecutiveEntry[] = [];
  for (const part of raw.split(",")) {
    const token = part.trim();
    if (!token) continue;
    const match = token.match(/^(\d{1,2})기\s+(.+)$/);
    if (match) {
      entries.push({ cohort: Number(match[1]), role: match[2].trim() });
    } else if (fallbackCohort != null) {
      entries.push({ cohort: fallbackCohort, role: token });
    }
  }
  return entries;
}

function formatExecutiveEntries(entries: ExecutiveEntry[]): string {
  return [...entries]
    .sort((a, b) => a.cohort - b.cohort || a.role.localeCompare(b.role, "ko"))
    .map((entry) => `${entry.cohort}기 ${entry.role}`)
    .join(", ")
    .slice(0, 120);
}

const blankDraft = (): Draft => ({
  name: "",
  cohort: null,
  team: null,
  department: "",
  studentYear: null,
  careers: [],
  executiveEntries: [],
  sortOrder: 0,
  publicConsent: false,
});

function toDraft(member: AdminMemberEntry): Draft {
  const entries = parseExecutiveEntries(member.roleTitle, member.executiveCohort ?? member.cohort);
  return {
    name: member.name,
    cohort: member.cohort,
    team: member.team,
    department: member.department ?? "",
    studentYear: member.studentYear ?? null,
    careers: Array.isArray(member.careers) ? member.careers : [],
    executiveEntries: entries,
    sortOrder: member.sortOrder,
    publicConsent: Boolean(member.publicConsentAt),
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
  initialMembers,
  initialSelectedId,
  actorId,
}: {
  initialMembers: AdminMemberEntry[];
  initialSelectedId?: string | null;
  actorId: string;
}) {
  const initialTarget = useMemo(() => {
    if (initialSelectedId) {
      return (
        initialMembers.find((item) => item.profileId === initialSelectedId || item.userId === initialSelectedId) ?? null
      );
    }
    return initialMembers[0] ?? null;
  }, [initialMembers, initialSelectedId]);

  const [members, setMembers] = useState<AdminMemberEntry[]>(initialMembers);
  const [selectedKey, setSelectedKey] = useState<string | null>(initialTarget?.key ?? null);
  const [draft, setDraft] = useState<Draft>(() => (initialTarget ? toDraft(initialTarget) : blankDraft()));
  const [execCohortInput, setExecCohortInput] = useState<string>(String(initialTarget?.executiveCohort ?? initialTarget?.cohort ?? 39));
  const [roleDraft, setRoleDraft] = useState<UserRole>(initialTarget?.role ?? "MEMBER");
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(initialTarget?.photoUrl ?? null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>("");
  const [frameDraft, setFrameDraft] = useState<PhotoFrame | "auto" | null>(null);
  const [autoFrame, setAutoFrame] = useState<PhotoFrame>({ s: 1, x: 0.5, y: 0 });
  const previewImgRef = useRef<HTMLImageElement>(null);
  useEffect(() => { setFrameDraft(null); }, [existingPhotoUrl]);
  const [cohortFilter, setCohortFilter] = useState<string>("ALL");
  const [teamFilter, setTeamFilter] = useState<string>("ALL");
  const [query, setQuery] = useState<string>("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [roleMessage, setRoleMessage] = useState("");
  const [roleError, setRoleError] = useState(false);
  const [pending, setPending] = useState(false);

  const selectedMember = useMemo(
    () => (selectedKey ? members.find((item) => item.key === selectedKey) ?? null : null),
    [members, selectedKey],
  );

  // 사진을 고르면 adapters.js의 자동 구도(얼굴 기준 3:4 자르기)를 거친 결과로 바꿔 미리보기·업로드한다
  const pickPhoto = async (file: File | null) => {
    setPhoto(file);
    const compose = (window as unknown as { __hyfeComposePhoto?: (input: File) => Promise<File> }).__hyfeComposePhoto;
    if (!file || typeof compose !== "function") return;
    try {
      const composed = await compose(file);
      setPhoto((current) => (current === file ? composed : current));
    } catch {
      // 맞추기에 실패하면 원본을 그대로 올린다(서버가 위쪽 기준으로 자름)
    }
  };

  useEffect(() => {
    if (!photo) {
      setPhotoPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const cohortOptions = useMemo(() => {
    const set = new Set<number>();
    let hasMissing = false;
    members.forEach((member) => {
      if (member.cohort == null) hasMissing = true;
      else set.add(member.cohort);
    });
    return { cohorts: [...set].sort((a, b) => b - a), hasMissing };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return members.filter((member) => {
      if (cohortFilter === "NONE" && member.cohort !== null) return false;
      if (cohortFilter !== "ALL" && cohortFilter !== "NONE" && String(member.cohort ?? "") !== cohortFilter) return false;
      if (teamFilter === "NONE" && member.team !== null) return false;
      if (teamFilter !== "ALL" && teamFilter !== "NONE" && member.team !== teamFilter) return false;
      if (needle) {
        const hay = `${member.name} ${member.loginId ?? ""} ${member.roleTitle ?? ""} ${member.department ?? ""}`.toLocaleLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [members, cohortFilter, teamFilter, query]);

  const reloadMembers = async (preferKey?: string | null) => {
    const [profilesRes, usersRes] = await Promise.all([
      responseData(await fetch("/api/admin/profiles", { cache: "no-store" })),
      responseData(await fetch("/api/admin/users", { cache: "no-store" })),
    ]);
    const rawProfiles = Array.isArray(profilesRes.profiles) ? (profilesRes.profiles as Array<Record<string, unknown>>) : [];
    const rawUsers = Array.isArray(usersRes.users) ? (usersRes.users as Array<Record<string, unknown>>) : [];

    const profileByUserId = new Map<string, Record<string, unknown>>();
    const standaloneProfiles: AdminMemberEntry[] = [];

    for (const p of rawProfiles) {
      const uid = typeof p.userId === "string" ? p.userId : null;
      if (uid) {
        profileByUserId.set(uid, p);
      } else {
        standaloneProfiles.push({
          key: `profile:${String(p.id)}`,
          userId: null,
          loginId: null,
          role: null,
          rejectedAt: null,
          profileId: String(p.id),
          name: String(p.name ?? ""),
          cohort: typeof p.cohort === "number" ? p.cohort : null,
          team: (p.team as Team | null) ?? null,
          department: typeof p.department === "string" ? p.department : null,
          studentYear: typeof p.studentYear === "number" ? p.studentYear : null,
          careers: Array.isArray(p.careers) ? (p.careers as Career[]) : [],
          roleTitle: typeof p.roleTitle === "string" ? p.roleTitle : null,
          isExecutive: Boolean(p.isExecutive),
          executiveCohort: typeof p.executiveCohort === "number" ? p.executiveCohort : null,
          sortOrder: typeof p.sortOrder === "number" ? p.sortOrder : 0,
          photoUrl: typeof p.photoUrl === "string" ? p.photoUrl : null,
          publicConsentAt: typeof p.publicConsentAt === "string" ? p.publicConsentAt : null,
        });
      }
    }

    // 관리자 계정도 목록에 넣고 이름 옆에 '관리자'로 표시 (선규 12/11: 예전에는 관리자를 빼서, 관리자로 바꾼 사람이 목록에서 사라졌음)
    const merged: AdminMemberEntry[] = rawUsers
      .filter((u) => !u.rejectedAt)
      .map((u) => {
      const uid = String(u.id);
      const p = profileByUserId.get(uid);
      return {
        key: `user:${uid}`,
        userId: uid,
        loginId: typeof u.loginId === "string" ? u.loginId : null,
        role: (u.role as UserRole) ?? "MEMBER",
        rejectedAt: typeof u.rejectedAt === "string" ? u.rejectedAt : null,
        profileId: p ? String(p.id) : null,
        name: String(p?.name ?? u.name ?? ""),
        cohort: p ? (typeof p.cohort === "number" ? p.cohort : null) : typeof u.cohort === "number" ? u.cohort : null,
        team: ((p?.team ?? u.team) as Team | null) ?? null,
        department: typeof p?.department === "string" ? p.department : null,
        studentYear: typeof p?.studentYear === "number" ? p.studentYear : null,
        careers: Array.isArray(p?.careers) ? (p.careers as Career[]) : [],
        roleTitle: typeof p?.roleTitle === "string" ? p.roleTitle : null,
        isExecutive: Boolean(p?.isExecutive),
        executiveCohort: typeof p?.executiveCohort === "number" ? p.executiveCohort : null,
        sortOrder: typeof p?.sortOrder === "number" ? p.sortOrder : 0,
        photoUrl: typeof p?.photoUrl === "string" ? p.photoUrl : null,
        publicConsentAt: typeof p?.publicConsentAt === "string" ? p.publicConsentAt : null,
      };
    });

    const combined = [...merged, ...standaloneProfiles].sort((a, b) => {
      const ca = a.cohort ?? -1;
      const cb = b.cohort ?? -1;
      if (ca !== cb) return cb - ca;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.name.localeCompare(b.name, "ko");
    });

    setMembers(combined);
    if (preferKey) {
      const next = combined.find((item) => item.key === preferKey || item.profileId === preferKey);
      if (next) {
        setSelectedKey(next.key);
        setDraft(toDraft(next));
        setExecCohortInput(String(next.executiveCohort ?? next.cohort ?? 39));
        setRoleDraft(next.role ?? "MEMBER");
        setExistingPhotoUrl(next.photoUrl);
      }
    }
    return combined;
  };

  const selectMember = (member: AdminMemberEntry) => {
    setSelectedKey(member.key);
    setDraft(toDraft(member));
    setExecCohortInput(String(member.executiveCohort ?? member.cohort ?? 39));
    setRoleDraft(member.role ?? "MEMBER");
    setExistingPhotoUrl(member.photoUrl);
    setPhoto(null);
    setMessage("");
    setIsError(false);
    setRoleMessage("");
    setRoleError(false);
  };

  const startNew = () => {
    setSelectedKey(null);
    setDraft(blankDraft());
    setExecCohortInput("39");
    setRoleDraft("MEMBER");
    setExistingPhotoUrl(null);
    setPhoto(null);
    setMessage("");
    setIsError(false);
    setRoleMessage("");
    setRoleError(false);
  };

  const updateDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const applyRole = async () => {
    if (!selectedMember?.userId || !selectedMember.role || roleDraft === selectedMember.role) return;
    if (roleDraft === "ADMIN" || selectedMember.role === "ADMIN") {
      const confirmMsg =
        roleDraft === "ADMIN"
          ? `${selectedMember.name} (${selectedMember.loginId ?? ""})에게 관리자 권한을 부여할까요?`
          : `${selectedMember.name}의 관리자 권한을 해제할까요?`;
      if (!window.confirm(confirmMsg)) return;
    }
    setPending(true);
    setRoleMessage("");
    setRoleError(false);
    try {
      await responseData(
        await fetch(`/api/admin/users/${encodeURIComponent(selectedMember.userId)}/role`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ role: roleDraft }),
        }),
      );
      await reloadMembers(selectedMember.key);
      setRoleMessage("권한을 변경했습니다.");
    } catch (error) {
      setRoleError(true);
      setRoleMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      const profileId = selectedMember?.profileId ?? null;
      const endpoint = profileId ? `/api/admin/profiles/${encodeURIComponent(profileId)}` : "/api/admin/profiles";
      const executiveCohort = draft.executiveEntries.length
        ? Math.max(...draft.executiveEntries.map((entry) => entry.cohort))
        : null;
      const roleTitle = formatExecutiveEntries(draft.executiveEntries);
      const isExecutive = draft.executiveEntries.length > 0;
      const payload = {
        ...(profileId || !selectedMember?.userId ? {} : { userId: selectedMember.userId }),
        name: draft.name.trim(),
        cohort: draft.cohort,
        executiveCohort,
        team: draft.team,
        department: draft.department.trim(),
        studentYear: draft.studentYear,
        careers: draft.careers.filter((career) => career.org.trim()).map((career) => ({ org: career.org.trim(), type: career.type })),
        roleTitle,
        isExecutive,
        sortOrder: draft.sortOrder,
        publicConsent: draft.publicConsent,
      };
      const data = await responseData(
        await fetch(endpoint, {
          method: profileId ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        }),
      );
      const savedId = profileId ?? (typeof data.id === "string" ? data.id : "");
      if (!savedId) throw new Error("프로필은 저장됐지만 ID를 받지 못했습니다.");
      if (photo) {
        const form = new FormData();
        form.append("photo", photo);
        if ((photo as File & { composed?: boolean }).composed) form.append("composed", "1");
        try {
          await responseData(await fetch(`/api/admin/profiles/${encodeURIComponent(savedId)}/photo`, { method: "POST", body: form }));
        } catch (error) {
          await reloadMembers(selectedMember?.key ?? `profile:${savedId}`);
          throw new Error(`프로필은 저장됐지만 사진 업로드에 실패했습니다: ${(error as Error).message}`);
        }
      }
      setPhoto(null);
      await reloadMembers(selectedMember?.key ?? `profile:${savedId}`);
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
    const profileId = selectedMember?.profileId;
    if (!profileId) return;
    if (
      !window.confirm(
        selectedMember?.userId
          ? `"${draft.name || "선택한"}" 공개 프로필을 삭제할까요?\n로그인 계정과 회원 권한은 그대로 남고 Member 명단에서만 빠집니다.`
          : `"${draft.name || "선택한"}" 공개 프로필을 삭제할까요?`,
      )
    ) return;
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      await responseData(await fetch(`/api/admin/profiles/${encodeURIComponent(profileId)}`, { method: "DELETE" }));
      if (selectedMember?.userId) {
        await reloadMembers(selectedMember.key);
      } else {
        await reloadMembers(null);
        startNew();
      }
      setMessage("프로필을 삭제했습니다.");
    } catch (error) {
      setIsError(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const expelSelectedMember = async () => {
    const userId = selectedMember?.userId;
    if (!userId || userId === actorId || selectedMember?.role === "ADMIN") return;
    if (
      !window.confirm(
        `${selectedMember.name} (${selectedMember.loginId ?? ""}) 회원을 강제 탈퇴시킬까요?\n프로필 삭제와 달리 로그인 계정·회원 권한·프로필이 모두 완전히 삭제되어 더 이상 로그인할 수 없습니다. 이 작업은 되돌릴 수 없습니다.`,
      )
    ) {
      return;
    }
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      await responseData(await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, { method: "DELETE" }));
      await reloadMembers(null);
      startNew();
      setMessage("회원을 강제 탈퇴 처리하고 계정과 프로필을 삭제했습니다.");
    } catch (error) {
      setIsError(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const removePhoto = async () => {
    const profileId = selectedMember?.profileId;
    if (!profileId) return;
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      await responseData(await fetch(`/api/admin/profiles/${encodeURIComponent(profileId)}/photo`, { method: "DELETE" }));
      setPhoto(null);
      setExistingPhotoUrl(null);
      await reloadMembers(selectedMember?.key);
      setMessage("프로필 사진을 삭제했습니다.");
    } catch (error) {
      setIsError(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };

  const previewPhoto = photoPreviewUrl || existingPhotoUrl || "";
  const savedFrame = parseFrame(existingPhotoUrl);
  const effectiveFrame: PhotoFrame | null = photo ? null : frameDraft === "auto" ? null : frameDraft ?? savedFrame;
  const shownFrame = effectiveFrame ?? autoFrame;
  const previewSrc = previewPhoto.replace(/#fit=.*$/, "");
  const setFramePart = (part: keyof PhotoFrame, value: number) => setFrameDraft({ ...(effectiveFrame ?? readAutoFrame(previewImgRef.current)), [part]: value });
  const saveFrame = async () => {
    const profileId = selectedMember?.profileId;
    if (!profileId || frameDraft === null) return;
    const frame = frameDraft === "auto" ? null : `${frameDraft.s},${frameDraft.x},${frameDraft.y}`;
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      await responseData(await fetch(`/api/admin/profiles/${encodeURIComponent(profileId)}/photo`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame }) }));
      await reloadMembers(selectedMember?.key);
      setFrameDraft(null);
      setMessage(frame ? "사진 위치를 저장했습니다." : "사진 위치를 자동 맞춤으로 되돌렸습니다.");
    } catch (error) {
      setIsError(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  };
  const fullCareers = draft.careers.filter((item) => item.type === "full" && item.org.trim());
  const internCareers = draft.careers.filter((item) => item.type === "intern" && item.org.trim());
  const deptLabel = [draft.department.trim(), draft.studentYear ? `${String(draft.studentYear).slice(-2)}학번` : ""]
    .filter(Boolean)
    .join(" · ");
  const roleSummary = formatExecutiveEntries(draft.executiveEntries);
  const roleLabel = roleSummary || (draft.team ? TEAM_SHORT[draft.team] : "");
  const visibilityStatus = !selectedMember?.profileId
    ? "프로필 없음 — 공개 프로필을 저장해야 합니다"
    : selectedMember.rejectedAt || selectedMember.role === "PENDING_USER"
      ? "승인 대기/거절 — 계정 승인 필요"
      : selectedMember.cohort == null
        ? "기수 없음 — 공개 명단에 표시되지 않습니다"
        : !selectedMember.publicConsentAt
          ? "공개 동의 없음 — 동의 기록 후 표시됩니다"
          : "공개 명단에 표시 중";
  const activeExecCohort = Number(execCohortInput);
  const hasValidExecCohort = Number.isInteger(activeExecCohort) && activeExecCohort >= 0 && activeExecCohort <= 99;
  const toggleExecutiveEntry = (roleName: string) => {
    if (!hasValidExecCohort) return;
    const exists = draft.executiveEntries.some((entry) => entry.cohort === activeExecCohort && entry.role === roleName);
    const next = exists
      ? draft.executiveEntries.filter((entry) => !(entry.cohort === activeExecCohort && entry.role === roleName))
      : [...draft.executiveEntries, { cohort: activeExecCohort, role: roleName }];
    updateDraft("executiveEntries", next);
  };

  return (
    <section className="block" aria-label="관리자 학회원 정보 수정">
      <div className="container">
        <div className={styles.controlsBar}>
          <div className={styles.controlsTop}>
            <div className={styles.filterRow}>
              <select
                aria-label="기수 필터"
                className={styles.cohortSelect}
                value={cohortFilter}
                onChange={(event) => setCohortFilter(event.target.value)}
              >
                <option value="ALL">전체 기수 ({members.length}명)</option>
                {cohortOptions.cohorts.map((cohort) => (
                  <option key={cohort} value={String(cohort)}>
                    {cohort}기
                  </option>
                ))}
                {cohortOptions.hasMissing ? <option value="NONE">기수 미등록</option> : null}
              </select>

              <div className={styles.teamPills} role="group" aria-label="팀 필터">
                <button
                  type="button"
                  className={styles.teamPill}
                  aria-pressed={teamFilter === "ALL"}
                  onClick={() => setTeamFilter("ALL")}
                >
                  전체
                </button>
                {TEAM_OPTIONS.map((team) => (
                  <button
                    key={team.value}
                    type="button"
                    className={styles.teamPill}
                    aria-pressed={teamFilter === team.value}
                    onClick={() => setTeamFilter(team.value)}
                  >
                    <span className={styles.teamDot} style={{ background: team.color }} />
                    {team.short}
                  </button>
                ))}
                <button
                  type="button"
                  className={styles.teamPill}
                  aria-pressed={teamFilter === "NONE"}
                  onClick={() => setTeamFilter("NONE")}
                >
                  미지정
                </button>
              </div>

              <input
                type="search"
                aria-label="학회원 검색"
                className={`field__control ${styles.searchInput}`}
                placeholder="이름 · 아이디 · 직무 검색"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>

            <div className={styles.toolbarActions}>
              <button className="btn btn--secondary btn--s" type="button" disabled={pending} onClick={startNew}>
                + 새 프로필
              </button>
              <a className="btn btn--secondary btn--s" href="/member">
                Member 목록
              </a>
            </div>
          </div>

          {filteredMembers.length ? (
            <div className={styles.memberGrid} role="listbox" aria-label={`필터된 학회원 ${filteredMembers.length}명`}>
              {filteredMembers.map((member) => (
                <button
                  key={member.key}
                  type="button"
                  className={styles.memberCard}
                  aria-pressed={selectedKey === member.key}
                  onClick={() => selectMember(member)}
                >
                  <span className={styles.memberThumb}>
                    {member.photoUrl ? <img src={member.photoUrl} alt="" /> : member.name.slice(0, 1) || "?"}
                  </span>
                  <span className={styles.memberMeta}>
                    <span className={styles.memberName}>
                      {member.name}
                      {member.role ? (
                        <span
                          className={`${styles.roleBadge} ${
                            member.role === "ADMIN"
                              ? styles.roleBadgeAdmin
                              : member.role === "PENDING_USER"
                                ? styles.roleBadgePending
                                : ""
                          }`}
                        >
                          {ROLE_LABELS[member.role]}
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.memberSub}>
                      {[
                        member.cohort != null ? `${member.cohort}기` : "기수 미정",
                        member.team ? TEAM_SHORT[member.team] : "팀 미정",
                        member.loginId ? `@${member.loginId}` : "프로필 전용",
                      ].join(" · ")}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className={styles.emptyFilter}>조건에 맞는 학회원이 없습니다.</p>
          )}
        </div>
      </div>

      <div className="container edit">
        <aside className="edit__preview">
          <p className="edit__k">미리보기</p>
          <ul className="people people--one">
            <li className="person">
              <div className="person__photo">
                {previewPhoto ? (
                  <img
                    key={previewSrc + (effectiveFrame ? "#manual" : "#auto")}
                    ref={previewImgRef}
                    src={previewSrc}
                    alt=""
                    {...(effectiveFrame ? { "data-nofit": "", style: frameStyle(effectiveFrame) } : {})}
                    onLoad={(e) => { const img = e.currentTarget; window.setTimeout(() => setAutoFrame(readAutoFrame(img)), 0); }}
                  />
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
          {selectedMember ? (
            <div className={styles.accountBox}><strong>홈페이지 공개 상태</strong><span>{visibilityStatus}</span></div>
          ) : null}
          {existingPhotoUrl && !photo && selectedMember?.profileId ? (
            <div className={styles.photoFit}>
              <p className={styles.photoFitHead}>
                사진 위치 <span>{effectiveFrame ? "직접 맞춤" : "자동 맞춤(어깨선 기준)"}</span>
              </p>
              <label className={styles.photoFitRow}>
                <span>크기</span>
                <input type="range" min={100} max={150} step={1} value={Math.round(shownFrame.s * 100)} onChange={(e) => setFramePart("s", Number(e.target.value) / 100)} />
                <output>{Math.round(shownFrame.s * 100)}%</output>
              </label>
              <label className={styles.photoFitRow}>
                <span>좌우</span>
                <input type="range" min={0} max={100} step={1} value={Math.round(shownFrame.x * 100)} disabled={shownFrame.s <= 1.001} onChange={(e) => setFramePart("x", Number(e.target.value) / 100)} />
                <output>{Math.round(shownFrame.x * 100)}</output>
              </label>
              <label className={styles.photoFitRow}>
                <span>위아래</span>
                <input type="range" min={0} max={100} step={1} value={Math.round(shownFrame.y * 100)} disabled={shownFrame.s <= 1.001} onChange={(e) => setFramePart("y", Number(e.target.value) / 100)} />
                <output>{Math.round(shownFrame.y * 100)}</output>
              </label>
              <p className={styles.photoFitHint}>크기를 키워야 좌우 · 위아래를 옮길 수 있습니다(빈칸이 생기지 않는 범위).</p>
              <div className={styles.photoActions}>
                <button type="button" className="btn btn--primary btn--s" disabled={pending || frameDraft === null} onClick={saveFrame}>위치 저장</button>
                <button type="button" className="btn btn--secondary btn--s" disabled={pending || (!savedFrame && frameDraft === null) || frameDraft === "auto"} onClick={() => setFrameDraft("auto")}>자동으로</button>
              </div>
            </div>
          ) : null}
          {selectedMember?.loginId ? (
            <div className={styles.accountBox}>
              <strong>계정 @{selectedMember.loginId}</strong>
              <span>
                현재 권한: {selectedMember.role ? ROLE_LABELS[selectedMember.role] : "—"}
                {selectedMember.rejectedAt ? " (거절됨)" : ""}
              </span>
              {!selectedMember.profileId ? <span>아직 프로필이 없어 저장 시 생성됩니다. 계정 승인과 홈페이지 공개는 별도이며, 공개 동의와 기수가 있어야 명단에 표시됩니다.</span> : null}
            </div>
          ) : null}
          <p className="edit__note">관리자 계정: 모든 학회원의 사진 · 직무 · 기수 · 팀 · 권한을 수정할 수 있습니다.</p>
        </aside>

        <form className="edit__form" onSubmit={save} noValidate>
          {selectedMember?.userId && selectedMember.role ? (
            <div className={styles.roleCard}>
              <div className={styles.roleCardHead}>
                <p className={styles.roleCardTitle}>계정 권한 조절 ({selectedMember.loginId})</p>
                <span className={styles.roleBadge}>{ROLE_LABELS[selectedMember.role]}</span>
              </div>
              <div className={styles.roleControls}>
                <select
                  aria-label="권한 선택"
                  className="field__control"
                  value={roleDraft}
                  disabled={pending || selectedMember.userId === actorId}
                  onChange={(event) => setRoleDraft(event.target.value as UserRole)}
                >
                  {(Object.entries(ROLE_LABELS) as Array<[UserRole, string]>).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  className="btn btn--secondary btn--s"
                  type="button"
                  disabled={pending || selectedMember.userId === actorId || roleDraft === selectedMember.role}
                  onClick={() => void applyRole()}
                >
                  권한 적용
                </button>
              </div>
              {selectedMember.userId === actorId ? (
                <p className="field__helper">본인 계정의 권한은 여기서 변경할 수 없습니다.</p>
              ) : null}
              {roleMessage ? (
                <p className={`edit__saved${roleError ? " is-error" : ""}`} style={{ marginTop: 0 }} role="status">
                  {roleMessage}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="edit__row">
            <div className="field">
              <label className="field__label" htmlFor="apPhoto">증명사진</label>
              <div className="field__wrap" style={{ padding: "var(--sp-3)" }}>
                <input
                  className="field__control"
                  type="file"
                  id="apPhoto"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => void pickPhoto(event.target.files?.[0] ?? null)}
                />
              </div>
              {selectedMember?.profileId && existingPhotoUrl ? (
                <div className={styles.photoActions}>
                  <button className="btn btn--secondary btn--s" type="button" disabled={pending} onClick={() => void removePhoto()}>
                    사진 삭제
                  </button>
                </div>
              ) : null}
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

          <div className="edit__row">
            <div className="field">
              <span className="field__label">임원 여부</span>
              <div className={styles.execRow}>
                <label className={styles.execCohortWrap}>
                  <input
                    type="number"
                    aria-label="임원 활동 기수"
                    className={styles.execCohortInput}
                    min={0}
                    max={99}
                    value={execCohortInput}
                    onChange={(event) => setExecCohortInput(event.target.value)}
                  />
                  <span>기</span>
                </label>
                <div className={styles.rolePills} role="group" aria-label="임원 여부 직무 선택">
                  {EXECUTIVE_ROLES.map((roleName) => {
                    const selected = hasValidExecCohort
                      && draft.executiveEntries.some((entry) => entry.cohort === activeExecCohort && entry.role === roleName);
                    return (
                      <button
                        key={roleName}
                        type="button"
                        className={styles.teamPill}
                        aria-pressed={selected}
                        disabled={!hasValidExecCohort}
                        onClick={() => toggleExecutiveEntry(roleName)}
                      >
                        {roleName}
                      </button>
                    );
                  })}
                </div>
              </div>
              {draft.executiveEntries.length ? (
                <div className={styles.execChips}>
                  {[...draft.executiveEntries]
                    .sort((a, b) => a.cohort - b.cohort || a.role.localeCompare(b.role, "ko"))
                    .map((entry) => (
                      <button
                        key={`${entry.cohort}-${entry.role}`}
                        type="button"
                        className={styles.execChip}
                        aria-label={`${entry.cohort}기 ${entry.role} 삭제`}
                        onClick={() =>
                          updateDraft(
                            "executiveEntries",
                            draft.executiveEntries.filter((item) => !(item.cohort === entry.cohort && item.role === entry.role)),
                          )
                        }
                      >
                        {entry.cohort}기 {entry.role} ×
                      </button>
                    ))}
                </div>
              ) : (
                <p className={styles.execNone}>선택된 임원 이력이 없습니다 (일반 학회원).</p>
              )}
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
                  value={draft.department}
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
            <p className="field__helper">계정 승인과 홈페이지 공개는 별도입니다. 공개 동의를 기록하고 프로필 기수를 입력해야 Member 명단에 표시됩니다. 기존 회원은 ‘내 정보 수정’에서 직접 공개 동의를 선택할 수 있습니다.</p>
          </div>

          <div className="edit__actions">
            <button className="btn btn--primary" type="submit" disabled={pending}>
              {pending ? "저장 중…" : "저장하기"}
            </button>
            {selectedMember?.profileId ? (
              <button
                className={`btn btn--secondary ${styles.dangerBtn}`}
                type="button"
                disabled={pending}
                onClick={() => void removeProfile()}
              >
                프로필 삭제
              </button>
            ) : null}
            {selectedMember?.userId && selectedMember.userId !== actorId && selectedMember.role !== "ADMIN" ? (
              <button
                className={`btn btn--secondary ${styles.dangerBtn}`}
                type="button"
                disabled={pending}
                onClick={() => void expelSelectedMember()}
              >
                회원 강제 탈퇴
              </button>
            ) : null}
            <a className="btn btn--secondary" href="/member">
              취소
            </a>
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
