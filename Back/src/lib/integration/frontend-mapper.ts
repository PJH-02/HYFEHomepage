import type { Role } from "@/lib/authorization/roles";
import type { IntegrationBootstrap } from "@/lib/integration/bootstrap";

type Row = Record<string, unknown>;
type Career = { org: string; type: "intern" | "full" };
export type FrontendPerson = {
  id: string; userId: string | null; name: string; gen: number; team: string;
  role: string; dept: string; studentYear: number | null; photo: string | null; careers: Career[];
  sortOrder?: number;
};
export type FrontendReport = {
  id: string; no: string; team: string; kind: string; co: string; title: string;
  gen: number | null; term: string; at: string; scope: "public" | "member"; hasPdf: boolean;
};
export type FrontendBootstrap = {
  routePath?: string;
  articleTitle?: string;
  session: { id: string; loginId: string; name: string; role: Role; cohort: number | null; needsProfileSetup?: boolean } | null;
  latestCohort: number;
  EXEC: Record<number, FrontendPerson[]>;
  PEOPLE: Record<number, FrontendPerson[]>;
  profiles: Row[];
  alumni: Array<{ org: string; dept: string; sector: string; type: "intern" | "full" | null }>;
  history: Array<{ y: string; items: string[][] }>;
  recruiting: { status: string; cohort: number; schedule: { start: string; end: string; rows: unknown[] }; applyEmail: string };
  applications: Array<{ id: string; loginId: string; name: string; gen: number | null; team: string; at: string; s: string }>;
  reports: FrontendReport[];
  interviews: Row[];
  cases: Row[];
  schedule: Row[];
  accessDenied?: string;
  bannerOverrides?: Array<{ pageKey: string; altText: string; overlayOpacity: number }>;
};

const TEAM_NAMES: Record<string, string> = { DERIVATIVES: "Derivatives", QUANT: "Quant", IBD: "IBD", IB: "IBD", RESEARCH: "Research", CORP_FINANCE: "Corporate Finance", CORP_ANALYSIS: "Corporate Analysis", DATA_MINING: "Data Mining" };
const TEAM_LABELS: Record<string, string> = { DERIVATIVES: "파생", QUANT: "퀀트", IBD: "IBD", RESEARCH: "리서치", CORP_FINANCE: "기업금융", CORP_ANALYSIS: "기업분석", DATA_MINING: "데이터마이닝" };
const BOARD_TEAMS: Record<string, string> = { TEAM_DERIVATIVES_OUTPUT: "Derivatives", TEAM_QUANT_OUTPUT: "Quant", TEAM_IB_OUTPUT: "IBD", TEAM_RESEARCH_OUTPUT: "Research" };
const KIND_NAMES: Record<string, string> = {
  corporate: "기업", company: "기업", industry: "산업", ipo: "IPO", "m&a": "M&A",
  macro: "매크로", product: "상품", ap: "AP", mm: "MM", fe: "FE", other: "기타",
};
// Reports 목록 「주제」 = 자료 분야에서 자동(주제 칸 없앰). 리서치(산업·기업)만 「○○리포트」, 다른 팀은 분야 이름 그대로. 분야가 없는 예전 글만 적어 둔 주제를 쓴다
const SUBJECT_NAMES: Record<string, string> = {
  corporate: "기업리포트", company: "기업리포트", industry: "산업리포트", ipo: "IPO", "m&a": "M&A",
  macro: "매크로", product: "상품", ap: "AP", mm: "MM", fe: "FE", other: "기타",
};
const text = (value: unknown): string => typeof value === "string" ? value : "";
// 관리자가 맞춘 증명사진 보정값(#fit=확대,좌우,위아래)만 넘긴다. 형식이 다르면 버림 → 화면에서 자동 맞춤.
const photoFit = (value: unknown): string => { const m = text(value).match(/#fit=(\d(?:\.\d+)?),(0(?:\.\d+)?|1),(0(?:\.\d+)?|1)$/); return m ? m[0] : ""; };
const record = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const cohort = (value: unknown, fallback = 0): number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 99 ? value : fallback;
const knownCohort = (value: unknown): number | null => value == null ? null : cohort(value);
const team = (value: unknown): string => TEAM_NAMES[text(value).toUpperCase()] ?? text(value);

function parts(value: unknown): { date: string; time: string } {
  const date = new Date(text(value));
  if (!Number.isFinite(date.getTime())) return { date: "", time: "" };
  const values = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return { date: `${values.year}-${values.month}-${values.day}`, time: `${values.hour}:${values.minute}` };
}

function careers(value: unknown): Career[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = record(item);
    return text(row.org) && (row.type === "intern" || row.type === "full")
      ? [{ org: text(row.org), type: row.type }] : [];
  });
}

function presenters(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value.map(record).map((row) => `${TEAM_LABELS[text(row.team)] ?? team(row.team)} ${text(row.name)}`.trim()).filter(Boolean).join(" · ");
}

export function mapInterviewRow(row: Row): Row {
  return { id: text(row.id), co: text(row.subject) || text(row.companyType), dept: text(row.department), type: ({ intern: "인턴", full: "정규직", FULL_TIME: "정규직", INTERN: "인턴" } as Record<string, string>)[text(row.employmentType)] ?? text(row.employmentType), gen: knownCohort(row.cohort), at: parts(row.createdAt).date.replaceAll("-", "."), title: text(row.title), body: text(row.content) || text(row.snippet), by: text(row.authorName) };
}

export function mapCaseRow(row: Row): Row {
  return { id: text(row.id), topic: "", file: text(row.attachmentId) ? `/api/attachments/${encodeURIComponent(text(row.attachmentId))}/download` : "", title: text(row.title), body: text(row.content) || text(row.snippet), bodyMatch: row.bodyMatch === true, gen: knownCohort(row.cohort), at: parts(row.createdAt).date.replaceAll("-", "."), by: presenters(row.presenters), presenters: Array.isArray(row.presenters) ? row.presenters.map(record).map((person) => [TEAM_LABELS[text(person.team)] ?? team(person.team), text(person.name)]) : [] };
}

export function mapReportRow(row: Row): FrontendReport {
  const date = parts(row.createdAt).date;
  const kind = text(row.subKind) || text(row.category);
  return {
    id: text(row.id), no: text(row.id),
    team: team(row.team) || BOARD_TEAMS[text(row.boardType)] || "Research",
    kind: KIND_NAMES[kind.toLowerCase()] ?? kind,
    co: SUBJECT_NAMES[text(row.subKind).toLowerCase()] || text(row.subject) || text(row.companyType), title: text(row.title),
    gen: knownCohort(row.cohort),
    term: date ? `${date.slice(2, 4)}-${Number(date.slice(5, 7)) >= 7 ? 2 : 1}` : "",
    at: date.replaceAll("-", "."),
    scope: row.visibility === "PUBLIC" ? "public" : "member",
    hasPdf: row.hasPdf === true,
  };
}

/** Only adapts authorized server data; it never grants access or inserts demo records. */
export function mapFrontendBootstrap(data: IntegrationBootstrap, accessDenied?: string): FrontendBootstrap {
  const people: Record<number, FrontendPerson[]> = {};
  const executives: Record<number, FrontendPerson[]> = {};
  for (const row of data.profiles) {
    if (row.cohort === null || row.cohort === undefined) continue;
    const gen = cohort(row.cohort);
    const person: FrontendPerson = {
      id: text(row.id), userId: text(row.userId) || null, name: text(row.name), gen,
      team: team(row.team), role: text(row.roleTitle), dept: text(row.department), studentYear: row.studentYear == null ? null : Number(row.studentYear),
      photo: row.photoUrl ? `/api/profiles/${encodeURIComponent(text(row.id))}/photo${photoFit(row.photoUrl)}` : null,
      careers: careers(row.careers),
      sortOrder: Number.isFinite(Number(row.sortOrder)) ? Number(row.sortOrder) : 0,
    };
    // The authored membersOf() renderer also includes executives. Keeping IDs here
    // avoids its historical name-based fallback from dropping ownership metadata.
    (people[gen] ??= []).push(person);
    if (row.isExecutive === true) {
      const execEntries = text(row.roleTitle)
        .split(",")
        .map((part) => part.trim().match(/^(\d{1,2})기\s+(.+)$/))
        .filter((match): match is RegExpMatchArray => Boolean(match))
        .map((match) => ({ cohort: Number(match[1]), role: match[2].trim() }));
      if (execEntries.length) {
        const seen = new Set<string>();
        for (const entry of execEntries) {
          const key = `${entry.cohort}:${entry.role}`;
          if (seen.has(key)) continue;
          seen.add(key);
          (executives[entry.cohort] ??= []).push({ ...person, role: entry.role });
        }
      } else {
        (executives[knownCohort(row.executiveCohort) ?? gen] ??= []).push(person);
      }
    }
  }
  const settings = record(data.recruiting);
  const schedule = settings.schedule && !Array.isArray(settings.schedule) ? record(settings.schedule) : settings;
  const history = new Map<string, string[][]>();
  for (const row of data.history) {
    const year = String(row.year ?? "");
    if (!year) continue;
    const items = history.get(year) ?? [];
    items.push([row.isHighlight === true ? "Award" : "Session", text(row.content), text(row.termLabel)]);
    history.set(year, items);
  }
  const session = data.sessionSafe;
  return {
    session: session ? { id: session.id, loginId: text((session as unknown as Row).loginId), name: session.name, role: session.role, cohort: session.cohort, needsProfileSetup: (session as unknown as Row).needsProfileSetup === true } : null,
    latestCohort: cohort(data.latestCohort, 39), EXEC: executives, PEOPLE: people,
    profiles: data.profiles.map((row) => ({
      id: text(row.id), userId: text(row.userId) || null, name: text(row.name),
      cohort: row.cohort == null ? null : cohort(row.cohort), team: text(row.team) || null,
      department: text(row.department), studentYear: row.studentYear == null ? null : Number(row.studentYear), careers: careers(row.careers), roleTitle: text(row.roleTitle),
      isExecutive: row.isExecutive === true, executiveCohort: row.executiveCohort == null ? null : cohort(row.executiveCohort), sortOrder: Number(row.sortOrder) || 0,
      publicConsentAt: text(row.publicConsentAt) || null, photoUrl: row.photoUrl ? `/api/profiles/${encodeURIComponent(text(row.id))}/photo${photoFit(row.photoUrl)}` : null,
    })),
    alumni: data.alumni.map((row) => ({ org: text(row.company) || "비공개", dept: text(row.roleTitle), sector: text(row.industry) || "기타", type: row.employmentType === "intern" || row.employmentType === "full" ? row.employmentType : null })),
    history: [...history].map(([y, items]) => ({ y, items })),
    recruiting: {
      status: ["soon", "open", "closed"].includes(text(settings.status).toLowerCase()) ? text(settings.status).toLowerCase() : "soon",
      cohort: cohort(settings.cohort, data.latestCohort),
      schedule: { start: text(schedule.start), end: text(schedule.end), rows: Array.isArray(schedule.rows) ? schedule.rows : [] },
      applyEmail: text(settings.applyEmail),
    },
    applications: data.applications.map((row) => ({ id: text(row.id), loginId: text(row.loginId), name: text(row.name), gen: knownCohort(row.cohort), team: team(row.team), at: parts(row.createdAt).date.slice(5).replace("-", "."), s: ({ PENDING: "wait", APPROVED: "ok", REJECTED: "no" } as Record<string, string>)[text(row.status)] ?? "wait" })),
    reports: data.reports.map(mapReportRow),
    interviews: data.interviews.map(mapInterviewRow),
    cases: data.cases.map(mapCaseRow),
    schedule: data.schedule.map((row) => {
      const start = parts(row.startsAt);
      const linked = data.cases.find((item) => item.id === row.sourcePostId);
      return { id: text(row.id), d: start.date, t: start.time, team: row.sourcePostId ? "cs" : text(row.scope) === "ALL" ? "all" : team(row.scope), w: text(row.title), who: linked ? presenters(linked.presenters) : "", presenters: linked ? mapCaseRow(linked).presenters : [] };
    }),
    ...(accessDenied ? { accessDenied } : {}),
  };
}
