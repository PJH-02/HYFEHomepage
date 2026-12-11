"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import styles from "./AdminApplications.module.css";

// 관리자 화면: 홈페이지로 받은 지원서 목록 (사용자 요청 2026-12-11). 비회원 제출, 관리자만 열람.
type Application = {
  id: string; cohort: number; name: string; email: string; phone: string; department: string; studentYear: number; team: string; fileName: string; fileSize: number; createdAt: string;
  birthDate: string | null; gender: string | null; grade: number | null; studentNo: string | null; doubleMajor: string | null; highSchool: string | null; military: string | null; careerGoal: string | null; graduationExpected: string | null; hasPhoto: boolean;
};
const MILITARY: Record<string, string> = { DONE: "군필", NOT_DONE: "미필", NA: "해당 없음" };
const GENDER: Record<string, string> = { M: "남", F: "여" };
const ym = (v: string | null) => (v && /^\d{4}-\d{2}$/.test(v) ? `${v.slice(0, 4)}년 ${Number(v.slice(5))}월` : "—");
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
  const [open, setOpen] = useState<string | null>(null);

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
            <thead><tr><th>이름</th><th>지원 팀</th><th>주 전공 · 학번</th><th>학년</th><th>연락처</th><th>제출</th><th aria-label="지원서" /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <Fragment key={r.id}>
                  <tr className={styles.row} aria-expanded={open === r.id} onClick={(e) => { if (!(e.target as HTMLElement).closest("a,button")) setOpen(open === r.id ? null : r.id); }}>
                    <td><span className={styles.who}>{r.hasPhoto ? <img className={styles.thumb} src={`/api/admin/applications/${encodeURIComponent(r.id)}/photo`} alt="" loading="lazy" /> : <span className={styles.thumb} aria-hidden="true">{r.name.slice(0, 1)}</span>}<b>{r.name}</b><small className={styles.cohort}>{r.cohort}기</small></span></td>
                    <td><span className={styles.team} data-team={r.team}>{TEAMS[r.team] ?? r.team}</span></td>
                    <td>{r.department} · {r.studentNo ?? `${String(r.studentYear).slice(2)}학번`}</td>
                    <td className={styles.num}>{r.grade ? `${r.grade}학년` : "—"}</td>
                    <td className={styles.num}>{r.phone}</td>
                    <td className={styles.num}>{when(r.createdAt)}</td>
                    <td className={styles.actions}>
                      <button type="button" className={styles.more} onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "접기" : "기본사항"}</button>
                      <a className="btn btn--primary btn--s" href={`/api/admin/applications/${encodeURIComponent(r.id)}/file`} target="_blank" rel="noopener">PDF 보기</a>
                      <button type="button" className={styles.del} onClick={() => void remove(r)}>삭제</button>
                    </td>
                  </tr>
                  {open === r.id ? (
                    <tr className={styles.detailRow}><td colSpan={7}>
                      <div className={styles.card}>
                        <div className={styles.photo}>{r.hasPhoto ? <img src={`/api/admin/applications/${encodeURIComponent(r.id)}/photo`} alt={`${r.name} 사진`} /> : <span>사진 없음</span>}</div>
                        <dl className={styles.facts}>
                          <div><dt>이름</dt><dd>{r.name}</dd></div>
                          <div><dt>생년월일</dt><dd>{r.birthDate ?? "—"}</dd></div>
                          <div><dt>성별</dt><dd>{r.gender ? GENDER[r.gender] ?? r.gender : "—"}</dd></div>
                          <div><dt>연락처</dt><dd>{r.phone}</dd></div>
                          <div><dt>이메일</dt><dd>{r.email}</dd></div>
                          <div><dt>학년 / 학번</dt><dd>{r.grade ? `${r.grade}학년` : "—"} / {r.studentNo ?? "—"}</dd></div>
                          <div><dt>주 전공</dt><dd>{r.department}</dd></div>
                          <div><dt>부(복수)전공</dt><dd>{r.doubleMajor ?? "없음"}</dd></div>
                          <div><dt>졸업 고등학교</dt><dd>{r.highSchool ?? "—"}</dd></div>
                          <div><dt>군필 여부</dt><dd>{r.military ? MILITARY[r.military] ?? r.military : "—"}</dd></div>
                          <div><dt>향후 희망 직군</dt><dd>{r.careerGoal ?? "—"}</dd></div>
                          <div><dt>졸업 예정</dt><dd>{ym(r.graduationExpected)}</dd></div>
                          <div className={styles.wide}><dt>희망 지원 팀</dt><dd>{TEAMS[r.team] ?? r.team}</dd></div>
                        </dl>
                      </div>
                    </td></tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
