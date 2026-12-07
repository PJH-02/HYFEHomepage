import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const libDir = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_BACK_DIR = resolve(libDir, "../..");
export const DEFAULT_REPO_DIR = resolve(DEFAULT_BACK_DIR, "..");

export interface DesignPipelinePaths {
  sourceDir?: string;
  backDir?: string;
  outputDir?: string;
  generatedDir?: string;
  legacyDir?: string;
  adaptersPath?: string;
}

export interface DomContractGroup {
  feature: string;
  reason: string;
  ids: string[];
}

export const REQUIRED_DOM_CONTRACTS: DomContractGroup[] = [
  {
    feature: "Navigation & Chrome",
    reason: "Header solid-scroll state, section side-nav, mobile drawer, and permission gate banners.",
    ids: ["siteHeader", "sideNav", "menu", "pageGate", "loginGate"],
  },
  {
    feature: "Home",
    reason: "Home report preview grid, curriculum accordion panels, and recruiting status badge.",
    ids: ["reportGrid", "panels", "recruitBadge"],
  },
  {
    feature: "About, History, Alumni, Member & Recruiting",
    reason: "Interactive charts, timelines, cohort member tabs, and recruiting schedule/badge.",
    ids: ["gantt", "donutSvg", "donutLegend", "histSeg", "histList", "cohortTabs", "cohortBody", "recBadge"],
  },
  {
    feature: "Auth & Login",
    reason: "Login form submission and inline validation messages.",
    ids: ["loginForm", "lgId", "lgPw", "lgKeep"],
  },
  {
    feature: "Signup",
    reason: "Signup form fields, inline ID check, password toggle/confirmation, consent, and pending registration.",
    ids: ["signupForm", "suName", "suGen", "suTeam", "suId", "suIdCheck", "suPw", "suPw2", "suMail", "suAgree", "suAgreeErr", "suResult"],
  },
  {
    feature: "Account Recovery",
    reason: "Find ID and password reset request forms and result banners.",
    ids: ["findIdForm", "fiName", "fiMail", "fiResult", "findPwForm", "fpId", "fpMail", "fpResult"],
  },
  {
    feature: "Profile Edit",
    reason: "Member profile editor, photo crop/upload, career list, consent toggle, and live preview card.",
    ids: ["editForm", "eWho", "eName", "eGen", "eRole", "eDept", "eCareers", "eAdd", "ePhoto", "eConsent", "eSaved", "editCard"],
  },
  {
    feature: "Reports",
    reason: "Report team/sub-kind filters, search input, table body, and empty state.",
    ids: ["rptTabs", "rptSub", "rptSeg", "rptQ", "rptBody", "rptEmpty"],
  },
  {
    feature: "Admin Approval",
    reason: "Pending member approval table and status filter segments.",
    ids: ["apBody", "apSeg"],
  },
  {
    feature: "Lounge Boards & Schedule",
    reason: "Interview review board, case study board, and monthly schedule calendar.",
    ids: [
      "ivType", "ivQ", "ivScope", "ivList", "ivEmpty", "ivCount",
      "csType", "csQ", "csScope", "csList", "csEmpty", "csCount",
      "schFilter", "schTitle", "schCal", "schListTitle", "schList",
    ],
  },
];

export const REQUIRED_FIELD_HELPERS = [
  "lgId", "lgPw",
  "fiName", "fiMail",
  "fpId", "fpMail",
  "suName", "suGen", "suTeam", "suId", "suPw", "suPw2", "suMail",
] as const;

export const REQUIRED_PASSWORD_TOGGLES = ["lgPw", "suPw", "suPw2"] as const;
export const REQUIRED_SIGNUP_TEAMS = ["파생상품", "퀀트", "IBD", "리서치"] as const;
export const REQUIRED_VISIBILITY_MARKERS = ["data-member", "data-guest", "member-bar", "admin-only"] as const;

export interface ContractValidationResult {
  ok: boolean;
  errors: string[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasId(html: string, id: string): boolean {
  return new RegExp(`\\bid=(?:"${escapeRegExp(id)}"|'${escapeRegExp(id)}')`, "i").test(html);
}

function findBalancedElement(source: string, tagName: string, openTagPattern: RegExp): { start: number; openEnd: number; end: number } | null {
  const openMatch = openTagPattern.exec(source);
  if (!openMatch || openMatch.index === undefined) return null;
  const start = openMatch.index;
  const openEnd = start + openMatch[0].length;
  const tags = new RegExp(`</?${escapeRegExp(tagName)}\\b[^>]*>`, "gi");
  tags.lastIndex = start;
  let depth = 0;
  let match: RegExpExecArray | null;
  while ((match = tags.exec(source))) {
    if (match[0].startsWith("</")) depth--;
    else if (!match[0].endsWith("/>")) depth++;
    if (depth === 0) return { start, openEnd, end: tags.lastIndex };
  }
  return null;
}

export function validateDesignContract(bodyHtml: string): ContractValidationResult {
  const errors: string[] = [];

  for (const group of REQUIRED_DOM_CONTRACTS) {
    for (const id of group.ids) {
      if (!hasId(bodyHtml, id)) {
        errors.push(`[${group.feature}] Missing required element id="${id}" (${group.reason})`);
      }
    }
  }

  for (const field of REQUIRED_FIELD_HELPERS) {
    const fieldBlock = findBalancedElement(
      bodyHtml,
      "div",
      new RegExp(`<div\\b[^>]*\\bdata-f=(?:"${escapeRegExp(field)}"|'${escapeRegExp(field)}')[^>]*>`, "i"),
    );
    if (!fieldBlock || !/\bfield__helper\b/.test(bodyHtml.slice(fieldBlock.start, fieldBlock.end))) {
      errors.push(`[Form Validation] Field wrapper data-f="${field}" with .field__helper is missing or malformed`);
    }
  }

  for (const targetId of REQUIRED_PASSWORD_TOGGLES) {
    const toggleRegex = new RegExp(`data-pw=(?:"${escapeRegExp(targetId)}"|'${escapeRegExp(targetId)}')`, "i");
    if (!toggleRegex.test(bodyHtml)) {
      errors.push(`[Auth/Signup UI] Password visibility toggle button [data-pw="${targetId}"] is missing`);
    }
  }

  const suTeamBlock = findBalancedElement(bodyHtml, "select", /<select\b[^>]*\bid=(?:"suTeam"|'suTeam')[^>]*>/i);
  if (suTeamBlock) {
    const selectMarkup = bodyHtml.slice(suTeamBlock.start, suTeamBlock.end);
    for (const team of REQUIRED_SIGNUP_TEAMS) {
      if (!selectMarkup.includes(team)) {
        errors.push(`[Signup] Team option "${team}" is missing inside #suTeam`);
      }
    }
  }

  for (const marker of REQUIRED_VISIBILITY_MARKERS) {
    if (!bodyHtml.includes(marker)) {
      errors.push(`[Role/Visibility] Required visibility marker "${marker}" is missing from authored markup`);
    }
  }

  return { ok: errors.length === 0, errors };
}

function requiredMatch(re: RegExp, text: string, label: string): RegExpExecArray {
  const match = re.exec(text);
  if (!match) throw new Error(`Expected source seam missing: ${label}`);
  return match;
}

export function extractAuthoredStyle(sourceHtml: string): string {
  return requiredMatch(/<style>([\s\S]*?)<\/style>/, sourceHtml, "authored inline <style>")[1];
}

export function extractAuthoredBody(sourceHtml: string): string {
  const bodyTag = requiredMatch(/<body[^>]*>/i, sourceHtml, "<body> start tag");
  const bodyStart = bodyTag.index! + bodyTag[0].length;
  const bodyEnd = requiredMatch(/<\/body>/i, sourceHtml, "</body> end tag").index!;
  let body = sourceHtml.slice(bodyStart, bodyEnd);

  // Exclude demo-only prototype panel regardless of attribute order.
  const protoMatch = /\s*<aside\b[^>]*\bid=(?:"proto"|'proto')[^>]*>/i.exec(body);
  if (!protoMatch || protoMatch.index === undefined) {
    throw new Error("Expected source seam missing: prototype panel (<aside id=\"proto\">)");
  }
  const protoRange = findBalancedElement(body, "aside", /\s*<aside\b[^>]*\bid=(?:"proto"|'proto')[^>]*>/i);
  if (!protoRange) {
    throw new Error("Unclosed prototype panel (<aside id=\"proto\">)");
  }
  body = body.slice(0, protoRange.start) + body.slice(protoRange.end);

  // Exclude executable inline/external scripts and inline onsubmit attributes.
  body = body.replace(/\s*<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  body = body.replace(/\s*<script\b[^>]*\/?>/gi, "");
  body = body.replace(/\s*<\/script>/gi, "");
  body = body.replace(/\s+onsubmit="[^"]*"/gi, "");
  body = body.replace(/\s+onsubmit='[^']*'/gi, "");

  // Rewrite relative mockup image references to Next.js public path.
  body = body.replace(/src="img\//g, 'src="/design/mockup/img/');
  body = body.replace(/src='img\//g, "src='/design/mockup/img/");

  // Empty dynamic home report grid container regardless of attribute order.
  const gridRange = findBalancedElement(body, "div", /<div\b[^>]*\bid=(?:"reportGrid"|'reportGrid')[^>]*>/i);
  if (!gridRange) {
    throw new Error("Expected dynamic content container missing: <div id=\"reportGrid\">");
  }
  body = body.slice(0, gridRange.openEnd) + body.slice(gridRange.end);

  return body;
}

export function extractAuthoredScript(sourceHtml: string): string {
  return requiredMatch(/<script>\r?\n([\s\S]*?)\r?\n<\/script>/, sourceHtml, "original authored <script>")[1].replace(/\r\n/g, "\n");
}

function replacePatternOnce(input: string, pattern: RegExp, replacement: string, label: string): string {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const matcher = new RegExp(pattern.source, flags);
  const matches = [...input.matchAll(matcher)];
  if (matches.length !== 1) {
    throw new Error(`Unexpected source seam (${matches.length} matches): ${label}`);
  }
  const match = matches[0];
  const start = match.index!;
  return input.slice(0, start) + replacement + input.slice(start + match[0].length);
}

function replaceBetweenPatterns(input: string, startPattern: RegExp, endPattern: RegExp, replacement: string, label: string): string {
  const startMatch = startPattern.exec(input);
  if (!startMatch || startMatch.index === undefined) {
    throw new Error(`Unexpected source section start missing: ${label}`);
  }
  const afterStart = startMatch.index + startMatch[0].length;
  const rest = input.slice(afterStart);
  const endMatch = endPattern.exec(rest);
  if (!endMatch || endMatch.index === undefined) {
    throw new Error(`Unexpected source section end missing: ${label}`);
  }
  return input.slice(0, startMatch.index) + replacement + rest.slice(endMatch.index);
}

export function transformAuthoredScript(sourceScript: string): string {
  let script = sourceScript;

  // Strip optional explicit mock markers if authored in Front.
  script = script.replace(/\/\*\s*@hyfe-mock:start\s*\*\/[\s\S]*?\/\*\s*@hyfe-mock:end\s*\*\//g, "");

  // Home-only hero intro & absolute hero image path.
  script = replacePatternOnce(script, /!location\.hash\.startsWith\('#\/'\)/, "location.pathname === '/'", "home-only hero intro");
  script = replacePatternOnce(script, /heroImg\.src\s*=\s*['"]img\/hero\.png['"]\s*;/, "heroImg.src = '/design/mockup/img/hero.png';", "absolute hero preload asset");
  script = replacePatternOnce(
    script,
    /pendingN\.textContent\s*=\s*APPLY\.filter\([^)]*\)\.length\s*;/,
    "if (typeof pendingN !== 'undefined') pendingN.textContent = APPLY.filter(a => a.s === 'wait').length;",
    "optional member bar pending count",
  );

  // Preserve real Next.js hrefs instead of rewriting to hash routes.
  script = replacePatternOnce(
    script,
    /[ \t]*document\.querySelectorAll\('a\[href\^="\/"\]'\)\.forEach\([\s\S]*?\);\s*\n/,
    "  // Authored public hrefs remain real Next.js paths.\n",
    "hash route link rewrite",
  );

  // Safe HTML escaping helper before PAGES.
  script = replacePatternOnce(
    script,
    /[ \t]*const\s+PAGES\s*=\s*\{/,
    "  const escapeSource = value => String(value ?? '').replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\n  const PAGES = {",
    "safe frontend text helper",
  );

  // Canonical pathname router seam.
  script = replacePatternOnce(
    script,
    /document\.title\s*=\s*realPage\[3\]\s*\+\s*' \| HYFE 한양금융공학회';/,
    "document.title = (BOOTSTRAP.articleTitle || realPage[3]) + ' | HYFE 한양금융공학회';",
    "authored article document title",
  );
  script = replacePatternOnce(
    script,
    /[ \t]*const\s+h\s*=\s*decodeURIComponent\(location\.hash\);\s*\n\s*routed\s*=\s*h\.startsWith\('#\/'\);\s*\n\s*document\.body\.classList\.toggle\('is-route',\s*routed\);\s*\n\s*const\s+path\s*=\s*routed\s*\?[^;\n]+;/,
    "    const path = window.__HYFE_BOOTSTRAP?.routePath || location.pathname.replace(/\\/$/, '') || '/';\n    routed = path !== '/';\n    document.body.classList.toggle('is-route', routed);",
    "canonical pathname router seam",
  );

  script = replacePatternOnce(script, /location\.replace\(['"]#\/login['"]\)/, "location.replace('/login')", "protected route redirect");
  script = replacePatternOnce(
    script,
    /realPage\s*=\s*routed\s*\?\s*REAL\[path\]\s*:\s*null;/,
    "realPage = routed && (!window.__HYFE_BOOTSTRAP?.accessDenied || path === '/lounge/interviews') ? REAL[path] : null;",
    "denied route display",
  );
  script = replacePatternOnce(
    script,
    /'\/find-password':\s*\['is-findpw',\s*'findPwHero',\s*'findPwTitle',\s*'Find Password'\],/,
    "'/find-password': ['is-findpw', 'findPwHero', 'findPwTitle', 'Find Password'], '/reset-password': ['is-findpw', 'findPwHero', 'findPwTitle', 'Reset Password'],",
    "reset-password route template",
  );
  script = replacePatternOnce(
    script,
    /navLinks\.forEach\(a\s*=>\s*a\.dataset\.route\s*===\s*topKey\s*\?\s*a\.setAttribute\('aria-current',\s*'page'\)\s*:\s*a\.removeAttribute\('aria-current'\)\);/,
    "navLinks.forEach(a => a.getAttribute('href') === topKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));",
    "active navigation link",
  );

  script = script.replace(/^[ \t]*addEventListener\('hashchange',\s*route\);\s*$/m, "  // Full page route changes are handled by Next.js.");
  script = script.replaceAll("decodeURIComponent(location.hash).startsWith('#/')", "location.pathname !== '/'");

  // Strip prototype state panel using code-identifier anchors (not version comments).
  script = replaceBetweenPatterns(
    script,
    /[ \t]*(?:\/\/[^\n]*\n\s*)?const\s+recruitData\s*=\s*\{/,
    /[ \t]*\/\*\s*=+\s*ABOUT/,
    "  const apply = () => {};\n\n",
    "prototype controls and fake state",
  );

  // Replace hardcoded member fixtures with BOOTSTRAP data.
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+LATEST\s*=\s*\d+\s*,\s*TEAM_ORDER\b/,
    /[ \t]*const\s+CAREER_TYPE\b/,
    "  const BOOTSTRAP = window.__HYFE_BOOTSTRAP || {};\n  const LATEST = BOOTSTRAP.latestCohort || 0, TEAM_ORDER = [['Derivatives', '파생상품팀'], ['Quant', '퀀트팀'], ['IBD', 'IBD팀'], ['Research', '리서치팀']];\n  const EXEC = BOOTSTRAP.EXEC || {};\n  const PEOPLE = BOOTSTRAP.PEOPLE || {};\n",
    "member fixture data",
  );

  // Inject live alumni, history, and recruiting schedule data from BOOTSTRAP.
  script = replacePatternOnce(
    script,
    /[ \t]*const\s+DCOL\s*=/,
    "  if (Array.isArray(BOOTSTRAP.alumni) && BOOTSTRAP.alumni.length) PLACE.splice(0, PLACE.length, ...BOOTSTRAP.alumni);\n  const DCOL =",
    "alumni data seam",
  );
  script = replacePatternOnce(
    script,
    /[ \t]*const\s+PERIOD\s*=\s*\{\s*recent:/,
    "  if (Array.isArray(BOOTSTRAP.history) && BOOTSTRAP.history.length) HIST.splice(0, HIST.length, ...BOOTSTRAP.history);\n  const PERIOD = { recent:",
    "history data seam",
  );
  script = replacePatternOnce(
    script,
    /[ \t]*\(\(\)\s*=>\s*\{\s*\n\s*const\s+g\s*=\s*document\.getElementById\('gantt'\)/,
    "  if (Array.isArray(BOOTSTRAP.recruiting?.schedule?.rows) && BOOTSTRAP.recruiting.schedule.rows.length) Object.assign(SCHEDULE, BOOTSTRAP.recruiting.schedule);\n  (() => {\n    const g = document.getElementById('gantt')",
    "recruiting schedule seam",
  );

  // Replace prototype profile identity & mock editor with session-backed helpers.
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+ME\s*=\s*['"][^'"]*['"]\s*;/,
    /[ \t]*const\s+isAdmin\s*=/,
    "  const ME = BOOTSTRAP.session?.id || '';\n",
    "fake profile identity",
  );
  script = script.replaceAll("(isAdmin() || p.name === ME)", "(isAdmin() || p.id === ME || p.userId === ME)");
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+isAdmin\s*=/,
    /[ \t]*(?:\/\*\s*가입 승인|const\s+APPLY\s*=\s*\[)/,
    "  function isAdmin() { return document.body.classList.contains('is-admin'); }\n  function canEdit(p) { return !!BOOTSTRAP.session && (isAdmin() || p.id === BOOTSTRAP.session.id || p.userId === BOOTSTRAP.session.id); }\n  function profileEditHref(p) { const own = p.userId === BOOTSTRAP.session?.id || p.id === BOOTSTRAP.session?.id; return isAdmin() && !own ? '/admin/profiles?profile=' + encodeURIComponent(p.id) : '/member/edit'; }\n  const allExec = () => Object.values(EXEC).flat();\n",
    "profile editor mock state",
  );

  // Replace mock applications, reports, interviews, case studies, and schedule fixtures.
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+APPLY\s*=\s*\[/,
    /[ \t]*let\s+apF\s*=/,
    "  const APPLY = BOOTSTRAP.applications || [];\n",
    "application fixture data",
  );
  script = replacePatternOnce(
    script,
    /apBody\.addEventListener\('click',\s*e\s*=>\s*\{[^}]*APPLY\.find\([^)]*\)\.s\s*=\s*b\.dataset\.ap;\s*renderAp\(\);\s*\}\);/,
    "// Approvals persist through the authorized admin API adapter.",
    "mock approval update",
  );
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+RPT\s*=\s*\[/,
    /[ \t]*let\s+rptTeam\s*=/,
    "  const RPT = BOOTSTRAP.reports || [];\n",
    "report fixture data",
  );
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+IV\s*=\s*\[/,
    /[ \t]*let\s+ivT\s*=/,
    "  const IV = BOOTSTRAP.interviews || [];\n",
    "interview fixture data",
  );
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+CASES\s*=\s*\[/,
    /[ \t]*const\s+CS_WHO\s*=/,
    "  const CASES = BOOTSTRAP.cases || [];\n",
    "case study fixture data",
  );
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+CS_WHO\s*=/,
    /[ \t]*const\s+whoText\s*=/,
    "  const CS_WHO = [];\n",
    "case study placeholder presenters",
  );
  script = script.replaceAll("  CASES.forEach(c => c.by = whoText());", "  // Presenter names are supplied by the protected bootstrap.");
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+SCH\s*=\s*\[/,
    /[ \t]*const\s+ymd\s*=/,
    "  const SCH = BOOTSTRAP.schedule || [];\n  const SCH_TODAY = new Date().toISOString().slice(0, 10), SCH_LABEL = { cs: 'Case Study', all: '학회 공통', Derivatives: 'Derivatives', Quant: 'Quant', IBD: 'IBD', Research: 'Research' };\n  let schY = new Date().getFullYear(), schM = new Date().getMonth(), schF = 'all', schSel = null;\n",
    "schedule fixture data",
  );

  // Strip prototype download blobs, mock auth/signup/logout handlers using code-identifier anchors.
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+SAMPLE_DOCX\s*=/,
    /[ \t]*function\s+makeBoard\s*\(/,
    "  // Original downloads retain their authored backend hrefs.\n",
    "fake file downloads",
  );
  script = replaceBetweenPatterns(
    script,
    /[ \t]*const\s+fErr\s*=/,
    /[ \t]*window\.__edReady\s*=/,
    "",
    "prototype auth, signup and logout handlers",
  );

  script = replacePatternOnce(
    script,
    /[ \t]*window\.__edReady\s*=\s*true;\s*apply\(\);/,
    "  window.__edReady = true; apply();\n  installLiveAdapters();",
    "runtime adapter start",
  );
  script = replacePatternOnce(
    script,
    /<td class="col-file">\$\{locked \?/,
    '<td class="col-file">${!r.hasPdf ? "" : locked ?',
    "report PDF presence affordance",
  );
  script = script.replace("rptBody.querySelectorAll('a[href^=\"/\"]:not([data-pdf])').forEach(a => a.setAttribute('href', '#' + a.getAttribute('href')));", "// Report links retain their real routes.");
  script = replacePatternOnce(
    script,
    /rptBody\.addEventListener\('change',\s*e\s*=>\s*\{[^}]*RPT\.find\([^)]*\)\.scope\s*=\s*s\.value;\s*renderRpt\(\);\s*\}\);/,
    "// Visibility changes persist through the admin API adapter.",
    "mock report visibility update",
  );

  // Rewrite remaining hash routes and apply XSS-safe escaping.
  script = script.replace(/#\/(?=[a-z])/g, "/");
  for (const expr of [
    "c.org", "p.photo", "p.name", "p.role", "p.dept || '학과 · 학번'", "p.dept || ''",
    "r.team", "r.co", "r.title", "r.at", "r.type", "r.topic", "h.y", "t", "n",
    "r.k", "r.note", "r", "s", "p.org", "p.dept", "e.w", "e.who",
  ]) {
    script = script.replaceAll("${" + expr + "}", "${escapeSource(" + expr + ")}");
  }
  script = script.replaceAll('data-who="${escapeSource(p.name)}"', 'data-who="${escapeSource(p.id)}"');
  script = script.replaceAll('href="/member/edit"', 'href="/member/edit?profile=${encodeURIComponent(p.id)}"');

  script = replacePatternOnce(
    script,
    /const\s+locked\s*=\s*r\.scope\s*===\s*'member'\s*&&\s*!member;/,
    "const locked = r.scope === 'member' && !member, reportId = encodeURIComponent(String(r.id || r.no));",
    "opaque report identifier",
  );
  script = script.replaceAll("${r.no}", "${reportId}");
  script = script.replace('href="/lounge/interviews"', 'href="/lounge/interviews/${encodeURIComponent(r.id)}"');
  script = script.replace('href="/lounge"', 'href="/lounge/case-study/${encodeURIComponent(r.id)}"');
  script = replacePatternOnce(
    script,
    /<span class="num">\$\{a\.id\}<\/span>/,
    '<span class="num">${escapeSource(a.loginId || a.id)}</span>',
    "human approval login ID",
  );
  script = script.replaceAll("${r.gen}기", "${r.gen == null ? '기수 미등록' : r.gen + '기'}");
  script = script.replaceAll("${a.gen}기", "${a.gen == null ? '기수 미등록' : a.gen + '기'}");
  script = script.replaceAll("${p.gen || n}", "${p.gen ?? n}");
  script = replacePatternOnce(
    script,
    /const\s+cnt\s*=\s*t\s*=>\s*seen\.filter\(r\s*=>\s*t\s*===\s*'all'\s*\|\|\s*r\.team\s*===\s*t\)\.length;/,
    "const cnt = t => BOOTSTRAP.reportCounts?.[t] ?? seen.filter(r => t === 'all' || r.team === t).length;",
    "authorized report counts",
  );
  for (const field of ["name", "id", "team", "at"]) {
    script = script.replaceAll("${a." + field + "}", "${escapeSource(a." + field + ")}");
  }
  script = replacePatternOnce(script, /발표 \$\{CS_WHO\.length\}명/, "발표 ${(e.presenters || []).length}명", "actual schedule presenter count");
  script = replacePatternOnce(script, /\$\{CS_WHO\.map\(\(\[t,\s*n\]\)\s*=>/, "${(e.presenters || []).map(([t, n]) =>", "actual schedule presenters");
  script = script.replace("new Date().toISOString().slice(0, 10)", "new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)");
  script = script.replace(
    "let schY = new Date().getFullYear(), schM = new Date().getMonth()",
    "let schY = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear(), schM = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCMonth()",
  );
  script = script.replace("DOW[dt.getDay()]", "DOW[dt.getUTCDay()]");

  return script;
}

export function sha256(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function canonicalText(bytes: Buffer | string): string {
  return bytes.toString().replace(/\r\n/g, "\n");
}

export function listFilesRecursive(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listFilesRecursive(path) : [path];
  });
}

function writeText(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function resolvePaths(options: DesignPipelinePaths = {}) {
  const backDir = options.backDir ?? DEFAULT_BACK_DIR;
  const repoDir = resolve(backDir, "..");
  return {
    backDir,
    sourceDir: options.sourceDir ?? join(repoDir, "Front", "design"),
    outputDir: options.outputDir ?? join(backDir, "public", "design"),
    generatedDir: options.generatedDir ?? join(backDir, "src", "lib", "frontend", "generated"),
    legacyDir: options.legacyDir ?? join(backDir, "public", "legacy"),
    adaptersPath: options.adaptersPath ?? join(backDir, "src", "lib", "frontend", "adapters.js"),
  };
}

export function syncDesign(options: DesignPipelinePaths = {}): { fileCount: number } {
  const paths = resolvePaths(options);
  const homeHtmlPath = join(paths.sourceDir, "mockup", "home.html");
  if (!existsSync(homeHtmlPath)) {
    throw new Error(
      `Missing Front source file: ${homeHtmlPath}. ` +
      `If building on Vercel with Root Directory "Back", enable "Include source files outside of the Root Directory in the Build Step".`,
    );
  }

  const html = readFileSync(homeHtmlPath, "utf8");
  const style = extractAuthoredStyle(html);
  const body = extractAuthoredBody(html);

  const contract = validateDesignContract(body);
  if (!contract.ok) {
    throw new Error(
      `Front/design DOM contract check failed (${contract.errors.length} issue(s)):\n` +
      contract.errors.map((error) => `  - ${error}`).join("\n"),
    );
  }

  const sourceScript = extractAuthoredScript(html);
  const clientScript = transformAuthoredScript(sourceScript);
  const liveAdapters = readFileSync(paths.adaptersPath, "utf8");
  const combinedRuntime = `// AUTO-GENERATED FROM Front/design — DO NOT EDIT\n${clientScript}\n${liveAdapters}`;

  const assetsSource = join(paths.sourceDir, "mockup", "img");
  const assetOutput = join(paths.outputDir, "mockup", "img");
  rmSync(join(paths.outputDir, "mockup"), { recursive: true, force: true });
  mkdirSync(join(paths.outputDir, "design-system"), { recursive: true });
  cpSync(join(paths.sourceDir, "design-system", "tokens.css"), join(paths.outputDir, "design-system", "tokens.css"));
  cpSync(join(paths.sourceDir, "design-system", "components.css"), join(paths.outputDir, "design-system", "components.css"));
  writeText(join(paths.outputDir, "mockup", "home.css"), style);
  writeText(join(paths.outputDir, "mockup", "home.html"), body);
  cpSync(assetsSource, assetOutput, { recursive: true });

  writeText(join(paths.generatedDir, "home.js"), `// AUTO-GENERATED FROM Front/design — DO NOT EDIT\n${clientScript}`);
  writeText(join(paths.generatedDir, "runtime.js"), combinedRuntime);
  writeText(
    join(paths.generatedDir, "runtime-source.ts"),
    `// AUTO-GENERATED FROM Front/design — DO NOT EDIT\nexport const runtimeSource = ${JSON.stringify(combinedRuntime)};\n`,
  );
  rmSync(join(paths.generatedDir, "source.js"), { force: true });
  writeText(
    join(paths.generatedDir, "source.ts"),
    `// AUTO-GENERATED FROM Front/design — DO NOT EDIT\nexport const authoredMarkup = ${JSON.stringify(canonicalText(body))};\n`,
  );

  const globalCss = join(paths.backDir, "src", "app", "globals.css");
  const legacyTokens = join(paths.backDir, "src", "styles", "tokens.css");
  if (existsSync(globalCss) && existsSync(legacyTokens)) {
    mkdirSync(join(paths.legacyDir, "app"), { recursive: true });
    mkdirSync(join(paths.legacyDir, "styles"), { recursive: true });
    cpSync(globalCss, join(paths.legacyDir, "app", "globals.css"));
    cpSync(legacyTokens, join(paths.legacyDir, "styles", "tokens.css"));
  }

  const files = [
    homeHtmlPath,
    join(paths.sourceDir, "design-system", "tokens.css"),
    join(paths.sourceDir, "design-system", "components.css"),
    ...listFilesRecursive(assetsSource),
  ];
  const manifest = Object.fromEntries(files.map((path) => {
    const sourcePath = relative(paths.sourceDir, path).replaceAll("\\", "/");
    const bytes = readFileSync(path);
    const textAsset = sourcePath.endsWith(".svg") || ["mockup/home.html", "design-system/tokens.css", "design-system/components.css"].includes(sourcePath);
    return [sourcePath, sha256(textAsset ? canonicalText(bytes) : bytes)];
  }));
  writeText(join(paths.outputDir, "source-sha256.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  return { fileCount: files.length };
}

export interface VerifyDesignResult {
  ok: boolean;
  checks: Array<{ ok: boolean; message: string }>;
}

export function verifyDesign(options: DesignPipelinePaths = {}): VerifyDesignResult {
  const paths = resolvePaths(options);
  const sourceHtml = readFileSync(join(paths.sourceDir, "mockup", "home.html"), "utf8");
  const generatedBody = readFileSync(join(paths.outputDir, "mockup", "home.html"), "utf8");
  const homeJs = readFileSync(join(paths.generatedDir, "home.js"), "utf8");
  const runtime = readFileSync(join(paths.generatedDir, "runtime.js"), "utf8");
  const manifest = JSON.parse(readFileSync(join(paths.outputDir, "source-sha256.json"), "utf8")) as Record<string, string>;

  const checks: Array<{ ok: boolean; message: string }> = [];
  const check = (condition: boolean, message: string) => {
    checks.push({ ok: condition, message });
  };

  const styleMatch = /<style>([\s\S]*?)<\/style>/.exec(sourceHtml);
  check(Boolean(styleMatch), "original inline style exists");
  if (styleMatch) {
    check(readFileSync(join(paths.outputDir, "mockup", "home.css")).equals(Buffer.from(styleMatch[1])), "authored stylesheet bytes preserved");
  }
  check(
    readFileSync(join(paths.sourceDir, "design-system", "tokens.css")).equals(readFileSync(join(paths.outputDir, "design-system", "tokens.css"))),
    "token stylesheet bytes preserved",
  );
  check(
    readFileSync(join(paths.sourceDir, "design-system", "components.css")).equals(readFileSync(join(paths.outputDir, "design-system", "components.css"))),
    "component stylesheet bytes preserved",
  );

  const expectedBody = extractAuthoredBody(sourceHtml);
  check(canonicalText(generatedBody) === canonicalText(expectedBody), "authored body tree preserved with only documented bootstrap/resource seams");

  const contract = validateDesignContract(generatedBody);
  check(contract.ok, contract.ok ? "required DOM contract elements preserved" : `required DOM contract check failed: ${contract.errors.join("; ")}`);

  for (const [path, expectedHash] of Object.entries(manifest)) {
    const sourcePath = join(paths.sourceDir, path);
    const outputPath = path.startsWith("mockup/img/")
      ? join(paths.outputDir, path)
      : path === "mockup/home.html" ? sourcePath : join(paths.outputDir, path);
    const sourceBytes = readFileSync(sourcePath);
    const textAsset = path.endsWith(".svg") || ["mockup/home.html", "design-system/tokens.css", "design-system/components.css"].includes(path);
    check(sha256(textAsset ? canonicalText(sourceBytes) : sourceBytes) === expectedHash, `canonical source hash ${path}`);
    if (path.startsWith("mockup/img/")) {
      check(sourceBytes.equals(readFileSync(outputPath)), `copied image bytes ${path}`);
    }
  }

  // Ensure prototype-only fake handlers are absent from stripped authored script (home.js) and runtime.
  check(!homeJs.includes("SAMPLE_DOCX") && !homeJs.includes("samplePdf") && !homeJs.includes("applicant01"), "fake download and application data removed");
  check(!homeJs.includes("TAKEN") && !homeJs.includes("location.hash = '#/"), "fake authentication and hash routing removed");
  check(!homeJs.includes("addEventListener('hashchange'"), "hash route listener removed");
  for (const forbidden of ["loginForm.addEventListener", "signupForm.addEventListener", "findIdForm.addEventListener", "findPwForm.addEventListener"]) {
    check(!homeJs.includes(forbidden), `prototype handler ${forbidden} stripped from home.js`);
  }
  check(runtime.includes("installLiveAdapters") && runtime.includes("/api/auth/login"), "live auth adapters generated");
  check(listFilesRecursive(join(paths.outputDir, "mockup", "img")).length > 0, "authored image tree copied");

  for (const [label, code] of [["home.js", homeJs], ["runtime.js", runtime]] as const) {
    try {
      new vm.Script(code, { filename: label });
      check(true, `generated ${label} has valid JavaScript syntax`);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      check(false, `generated ${label} has valid JavaScript syntax (${detail})`);
    }
  }

  return { ok: checks.every((item) => item.ok), checks };
}
