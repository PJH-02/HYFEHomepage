"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "./AdminApplications.module.css";

// 관리자 화면: 홈페이지로 받은 지원서 목록 (사용자 요청 2026-12-11). 비회원 제출, 관리자만 열람.
type Application = { id: string; cohort: number; name: string; email: string; phone: string; department: string; studentYear: number; team: string; fileName: string; fileSize: number; createdAt: string };
const TEAMS: Record<string, string> = { DERIVATIVES: "파생상품", QUANT: "퀀트", IBD: "IBD", RESEARCH: "리서치" };

function when(iso: string) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

export function AdminApplications() {
  const [rows, setRows] = useState<Application[] | null>(null);
  const [error, setError] = useState("");
  const [team, setTeam] = useState("ALL");
  const [cohort, setCohort] = useState<number | "ALL">("ALL");

  const load = async () => {
    setError("");
    try {
      const response = await fetch("/api/admin/applications", { cache: "no-store", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error(data.message || "지원서를 불러오지 못했습니다.");
      setRows(data.applications as Application[]);
    } catch (e) {
      setError((e as Error).message);
      setRows([]);
    }
  };
  useEffect(() => { void load(); }, []);

  const cohorts = useMemo(() => [...new Set((rows ?? []).map((r) => r.cohort))].sort((a, b) => b - a), [rows]);
  const shown = (rows ?? []).filter((r) => (team === "ALL" || r.team === team) && (cohort === "ALL" || r.cohort === cohort));
  const count = (t: string) => (rows ?? []).filter((r) => (t === "ALL" || r.team === t) && (cohort === "ALL" || r.cohort === cohort)).length;

  const remove = async (row: Application) => {
    if (!window.confirm(`${row.name}님의 지원서를 목록에서 지울까요?`)) return;
    const response = await fetch(`/api/admin/applications/${encodeURIComponent(row.id)}`, { method: "DELETE", credentials: "same-origin" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) { window.alert(data.message || "삭제하지 못했습니다."); return; }
    await load();
  };

  return (
    <section className={styles.wrap} aria-labelledby="adminAppsTitle">
      <div className={styles.head}>
        <div>
          <h2 id="adminAppsTitle" className={styles.title}>지원서</h2>
          <p className={styles.sub}>홈페이지로 받은 지원서입니다. 관리자만 볼 수 있습니다. 모집 상태(예정 · 모집 중 · 마감)와 모집 기수는 <a href="/admin/recruiting">리쿠르팅 설정</a>에서 바꿉니다.</p>
        </div>
        <div className={styles.tools}>
          {cohorts.length > 1 ? (
            <select aria-label="기수" value={cohort} onChange={(e) => setCohort(e.target.value === "ALL" ? "ALL" : Number(e.target.value))}>
              <option value="ALL">전체 기수</option>
              {cohorts.map((c) => <option key={c} value={c}>{c}기</option>)}
            </select>
          ) : null}
          <button type="button" className="btn btn--secondary btn--s" onClick={() => void load()}>새로고침</button>
        </div>
      </div>
      <div className={styles.tabs} role="group" aria-label="지원 팀">
        {["ALL", ...Object.keys(TEAMS)].map((t) => (
          <button key={t} type="button" aria-pressed={team === t} className={styles.tab} onClick={() => setTeam(t)}>
            {t === "ALL" ? "전체" : TEAMS[t]} <span>{count(t)}</span>
          </button>
        ))}
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {rows === null ? <p className={styles.empty}>불러오는 중…</p> : shown.length === 0 ? <p className={styles.empty}>아직 받은 지원서가 없습니다.</p> : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>이름</th><th>지원 팀</th><th>학과 · 학번</th><th>연락처</th><th>이메일</th><th>제출</th><th aria-label="지원서" /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b><small className={styles.cohort}>{r.cohort}기</small></td>
                  <td><span className={styles.team} data-team={r.team}>{TEAMS[r.team] ?? r.team}</span></td>
                  <td>{r.department} · {String(r.studentYear).slice(2)}학번</td>
                  <td className={styles.num}>{r.phone}</td>
                  <td className={styles.num}>{r.email}</td>
                  <td className={styles.num}>{when(r.createdAt)}</td>
                  <td className={styles.actions}>
                    <a className="btn btn--primary btn--s" href={`/api/admin/applications/${encodeURIComponent(r.id)}/file`} target="_blank" rel="noopener">PDF 보기</a>
                    <button type="button" className={styles.del} onClick={() => void remove(r)}>삭제</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
