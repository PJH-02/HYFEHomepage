"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import styles from "./AdminMemberManagement.module.css";

type AdminUser = { id: string; loginId: string; name: string; role: "PENDING_USER" | "MEMBER" | "INTERVIEW_REVIEWER" | "ADMIN"; cohort: number | null; team: string | null; rejectedAt: string | null };
const roleNames: Record<AdminUser["role"], string> = { PENDING_USER: "승인 대기", MEMBER: "일반회원", INTERVIEW_REVIEWER: "면접 후기 열람·작성 허가", ADMIN: "관리자" };

export function AdminMemberManagement({ actorId }: { actorId: string }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, AdminUser["role"]>>({});
  const [createLoginId, setCreateLoginId] = useState("hyfeadmin");
  const [createName, setCreateName] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createPasswordConfirm, setCreatePasswordConfirm] = useState("");
  const [createMessage, setCreateMessage] = useState("");
  const [creating, setCreating] = useState(false);
  const inFlight = useRef(new Set<string>());
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok || data.ok !== true || !Array.isArray(data.users)) throw new Error("회원 목록을 불러오지 못했습니다.");
      setUsers(data.users);
      setLoaded(true);
      setError("");
      return data.users as AdminUser[];
    } catch (e) { setError(e instanceof Error ? e.message : "회원 목록을 불러오지 못했습니다."); return null; }
  }, []);
  useEffect(() => {
    void refresh();
    const listener = (event: Event) => { const rows = (event as CustomEvent<AdminUser[]>).detail; if (Array.isArray(rows)) { setUsers(rows); setLoaded(true); setError(""); } else void refresh(); };
    document.addEventListener("hyfe:admin-users-updated", listener);
    return () => document.removeEventListener("hyfe:admin-users-updated", listener);
  }, [refresh]);
  const filtered = useMemo(() => { const needle = query.trim().toLocaleLowerCase(); return users.filter(user => !needle || user.name.toLocaleLowerCase().includes(needle) || user.loginId.toLocaleLowerCase().includes(needle)); }, [users, query]);
  const pageSize = 50, pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
  useEffect(() => { if (page >= pageCount) setPage(Math.max(0, pageCount - 1)); }, [page, pageCount]);
  const update = async (user: AdminUser, role: AdminUser["role"]) => {
    if (inFlight.current.has(user.id)) return;
    if (role === user.role) return;
    if (role === "ADMIN" || user.role === "ADMIN") {
      if (!window.confirm(role === "ADMIN" ? `${user.name} (${user.loginId})에게 관리자 권한을 부여할까요?` : `${user.name}의 관리자 권한을 해제할까요?`)) return;
    }
    inFlight.current.add(user.id); setBusy(user.id); setError("");
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}/role`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ role }) });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error(data.message || "권한을 저장하지 못했습니다.");
      const updated = await refresh();
      if (!updated) return;
      document.dispatchEvent(new CustomEvent("hyfe:admin-users-updated", { detail: updated }));
    } catch (e) { setError(e instanceof Error ? e.message : "권한을 저장하지 못했습니다."); }
    finally { inFlight.current.delete(user.id); setBusy(null); }
  };
  const createAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateMessage("");
    if (createPassword.length < 12 || createPassword.length > 128) { setCreateMessage("비밀번호는 12~128자로 입력하세요."); return; }
    if (!/[A-Za-z]/.test(createPassword) || !/\d/.test(createPassword)) { setCreateMessage("비밀번호에 영문과 숫자를 모두 포함하세요."); return; }
    if (createPassword !== createPasswordConfirm) { setCreateMessage("비밀번호가 서로 다릅니다."); return; }
    setCreating(true);
    try {
      const response = await fetch("/api/admin/users", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ loginId: createLoginId.trim(), name: createName.trim(), password: createPassword, passwordConfirm: createPasswordConfirm }) });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error(data.message || "관리자 계정을 만들지 못했습니다.");
      setCreatePassword(""); setCreatePasswordConfirm(""); setCreateName("");
      setCreateMessage("관리자 계정을 만들었습니다. 새 계정으로 로그인해 본인 프로필을 완성한 뒤 기존 vat1113 계정 권한을 변경하세요.");
      await refresh();
    } catch (error) { setCreateMessage(error instanceof Error ? error.message : "관리자 계정을 만들지 못했습니다."); }
    finally { setCreating(false); }
  };
  return <section aria-label="회원·권한 관리" className={styles.section}>
    <h2>회원·권한 관리</h2>
    <form className={styles.createForm} aria-label="관리자 계정 생성" onSubmit={createAdmin}>
      <h3>관리자 계정 만들기</h3>
      <p>새 계정은 관리자 권한으로 생성됩니다. 본인 프로필을 완성한 뒤 기존 계정 권한을 조정하세요.</p>
      <div><label htmlFor="new-admin-login-id">아이디</label><input id="new-admin-login-id" required minLength={4} maxLength={16} pattern="[A-Za-z0-9]{4,16}" value={createLoginId} onChange={event => setCreateLoginId(event.target.value)} autoComplete="off" /></div>
      <div><label htmlFor="new-admin-name">이름</label><input id="new-admin-name" required minLength={2} maxLength={40} value={createName} onChange={event => setCreateName(event.target.value)} /></div>
      <div><label htmlFor="new-admin-password">비밀번호</label><input id="new-admin-password" required type="password" minLength={12} maxLength={128} value={createPassword} onChange={event => setCreatePassword(event.target.value)} autoComplete="new-password" /></div>
      <div><label htmlFor="new-admin-password-confirm">비밀번호 확인</label><input id="new-admin-password-confirm" required type="password" minLength={12} maxLength={128} value={createPasswordConfirm} onChange={event => setCreatePasswordConfirm(event.target.value)} autoComplete="new-password" /></div>
      <button type="submit" disabled={creating}>{creating ? "계정 만드는 중…" : "관리자 계정 생성"}</button>
      {createMessage && <p role="status">{createMessage}</p>}
    </form>
    <label style={{ display: "block", margin: "12px 0" }}>회원 검색 <input aria-label="회원 검색" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} placeholder="이름 또는 아이디" /></label>
    <p aria-live="polite">{filtered.length ? `${filtered.length}명` : !loaded ? "회원 목록을 불러오는 중입니다." : query ? "검색 결과가 없습니다. 미등록 계정인지 확인하세요." : "등록된 회원이 없습니다."}</p>
    {error && <p role="alert">{error}</p>}
    <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>아이디</th><th>이름</th><th>팀</th><th>상태</th><th>현재 권한</th><th>권한 변경</th></tr></thead><tbody>
      {visible.map(user => { const draft = drafts[user.id] ?? user.role; return <tr key={user.id} data-user-id={user.id}><td>{user.loginId}</td><td>{user.name}</td><td>{user.team || "—"}</td><td>{user.rejectedAt ? "거절" : user.role === "PENDING_USER" ? "승인 대기" : "승인"}</td><td>{roleNames[user.role]}</td><td><select aria-label={`${user.loginId} 권한`} name="role" value={draft} disabled={busy === user.id || user.id === actorId} onChange={event => setDrafts(prev => ({ ...prev, [user.id]: event.target.value as AdminUser["role"] }))}>{Object.entries(roleNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select> <button type="button" disabled={busy === user.id || user.id === actorId || draft === user.role} onClick={() => void update(user, draft)}>{busy === user.id ? "저장 중" : "권한 적용"}</button></td></tr>; })}
    </tbody></table></div>
    {pageCount > 1 && <nav aria-label="회원 검색 결과 페이지"><button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button> {page + 1} / {pageCount} <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>다음</button></nav>}
  </section>;
}
