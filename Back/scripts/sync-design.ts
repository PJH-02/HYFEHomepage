import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const backDir = resolve(scriptDir, "..");
const repoDir = resolve(backDir, "..");
const sourceDir = join(repoDir, "Front", "design");
const outputDir = join(backDir, "public", "design");
const html = readFileSync(join(sourceDir, "mockup", "home.html"), "utf8");

function requiredMatch(re: RegExp, text: string, label: string): RegExpExecArray {
  const match = re.exec(text);
  if (!match) throw new Error(`Expected source seam missing: ${label}`);
  return match;
}

function sha256(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function canonicalText(bytes: Buffer | string): string {
  return bytes.toString().replace(/\r\n/g, "\n");
}

function writeText(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

const style = requiredMatch(/<style>([\s\S]*?)<\/style>/, html, "authored inline style")[1];
const bodyTag = requiredMatch(/<body[^>]*>/, html, "body start");
const bodyStart = bodyTag.index! + bodyTag[0].length;
const bodyEnd = requiredMatch(/<\/body>/, html, "body end").index!;
let body = html.slice(bodyStart, bodyEnd);

// The exact demo-only prototype panel and executable scripts are excluded at extraction.
const prototype = requiredMatch(/\s*<aside class="proto" id="proto"[\s\S]*?<\/aside>/, body, "prototype panel")[0];
body = body.replace(prototype, "");
body = body.replace(/\s*<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
body = body.replace(/\s*<script\b[^>]*\/?>/gi, "");
body = body.replace(/\s*<\/script>/gi, "");
body = body.replace(/\s+onsubmit="[^"]*"/gi, "");
body = body.replace(/src="img\//g, 'src="/design/mockup/img/');
function emptyInnerDiv(source: string, selector: string): string {
  const start = source.indexOf(selector);
  if (start < 0) throw new Error("Expected dynamic content container missing: " + selector);
  const openEnd = source.indexOf(">", start) + 1;
  const tags = /<\/?div\b[^>]*>/gi;
  tags.lastIndex = start;
  let depth = 0;
  let match: RegExpExecArray | null;
  while ((match = tags.exec(source))) {
    if (match[0].startsWith("</")) depth--;
    else if (!match[0].endsWith("/>")) depth++;
    if (depth === 0) return source.slice(0, openEnd) + source.slice(tags.lastIndex);
  }
  throw new Error("Unclosed dynamic content container: " + selector);
}
body = emptyInnerDiv(body, '<div class="report-grid" id="reportGrid">');

const sourceScript = requiredMatch(/<script>\r?\n([\s\S]*?)\r?\n<\/script>/, html, "original authored JavaScript")[1].replace(/\r\n/g, "\n");
function replaceOnce(input: string, from: string, to: string, label: string): string {
  const first = input.indexOf(from);
  if (first < 0 || input.indexOf(from, first + from.length) >= 0) throw new Error(`Unexpected source seam: ${label}`);
  return input.slice(0, first) + to + input.slice(first + from.length);
}
function replaceSection(input: string, start: string, end: string, to: string, label: string): string {
  const first = input.indexOf(start);
  const last = input.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw new Error(`Unexpected source section: ${label}`);
  return input.slice(0, first) + to + input.slice(last);
}
let clientScript = sourceScript;
const liveAdapters = readFileSync(join(backDir, "src", "lib", "frontend", "adapters.js"), "utf8");
clientScript = replaceOnce(clientScript, "!location.hash.startsWith('#/')", "location.pathname === '/'", "home-only hero intro");
clientScript = replaceOnce(clientScript, "heroImg.src = 'img/hero.png';", "heroImg.src = '/design/mockup/img/hero.png';", "absolute hero preload asset");
clientScript = replaceOnce(clientScript, "pendingN.textContent = APPLY.filter(a => a.s === 'wait').length;", "if (typeof pendingN !== 'undefined') pendingN.textContent = APPLY.filter(a => a.s === 'wait').length;", "optional member bar pending count");
clientScript = replaceOnce(clientScript,
  "  document.querySelectorAll('a[href^=\"/\"]').forEach(a => { const p = a.getAttribute('href'); a.dataset.route = p; a.setAttribute('href', p === '/' ? '#home' : '#' + p); });",
  "  // Authored public hrefs remain real Next.js paths.", "hash route link rewrite");
clientScript = replaceOnce(clientScript, "  const PAGES = {", "  const escapeSource = value => String(value ?? '').replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\n  const PAGES = {", "safe frontend text helper");
clientScript = replaceOnce(clientScript,
  "    const h = decodeURIComponent(location.hash);\n    routed = h.startsWith('#/');\n    document.body.classList.toggle('is-route', routed);\n    const path = routed ? h.slice(1).split('#')[0].replace(/\\/$/, '') : '/';",
  "    const path = window.__HYFE_BOOTSTRAP?.routePath || location.pathname.replace(/\\/$/, '') || '/';\n    routed = path !== '/';\n    document.body.classList.toggle('is-route', routed);", "canonical pathname router seam");
clientScript = replaceOnce(clientScript, "location.replace('#/login')", "location.replace('/login')", "protected route redirect");
clientScript = replaceOnce(clientScript, "realPage = routed ? REAL[path] : null;", "realPage = routed && (!window.__HYFE_BOOTSTRAP?.accessDenied || path === '/lounge/interviews') ? REAL[path] : null;", "denied route display");
clientScript = replaceOnce(clientScript, "'/find-password': ['is-findpw', 'findPwHero', 'findPwTitle', 'Find Password'],", "'/find-password': ['is-findpw', 'findPwHero', 'findPwTitle', 'Find Password'], '/reset-password': ['is-findpw', 'findPwHero', 'findPwTitle', 'Reset Password'],", "reset-password route template");
clientScript = replaceOnce(clientScript, "navLinks.forEach(a => a.dataset.route === topKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));",
  "navLinks.forEach(a => a.getAttribute('href') === topKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));", "active navigation link");
clientScript = clientScript.replace("  addEventListener('hashchange', route);", "  // Full page route changes are handled by Next.js.");
clientScript = clientScript.replace("decodeURIComponent(location.hash).startsWith('#/')", "location.pathname !== '/'");
clientScript = replaceSection(clientScript, "  // 시안 상태 패널 (v8", "  /* ===== ABOUT 움직임", "  const apply = () => {};\n\n", "prototype controls and fake state");
clientScript = replaceSection(clientScript, "  const LATEST = 39, TEAM_ORDER", "  const CAREER_TYPE", "  const BOOTSTRAP = window.__HYFE_BOOTSTRAP || {};\n  const LATEST = BOOTSTRAP.latestCohort || 0, TEAM_ORDER = [['Derivatives', '파생상품팀'], ['Quant', '퀀트팀'], ['IBD', 'IBD팀'], ['Research', '리서치팀']];\n  const EXEC = BOOTSTRAP.EXEC || {};\n  const PEOPLE = BOOTSTRAP.PEOPLE || {};\n", "member fixture data");
clientScript = replaceOnce(clientScript, "  // v33: 정규직 · 인턴십 합쳐 업종별 비율 도넛", "  if (Array.isArray(BOOTSTRAP.alumni) && BOOTSTRAP.alumni.length) PLACE.splice(0, PLACE.length, ...BOOTSTRAP.alumni);\n  // v33: 정규직 · 인턴십 합쳐 업종별 비율 도넛", "alumni data seam");
clientScript = replaceOnce(clientScript, "  const PERIOD = { recent:", "  if (Array.isArray(BOOTSTRAP.history) && BOOTSTRAP.history.length) HIST.splice(0, HIST.length, ...BOOTSTRAP.history);\n  const PERIOD = { recent:", "history data seam");
clientScript = replaceOnce(clientScript, "  (() => {\n    const g = document.getElementById('gantt')", "  if (Array.isArray(BOOTSTRAP.recruiting?.schedule?.rows) && BOOTSTRAP.recruiting.schedule.rows.length) Object.assign(SCHEDULE, BOOTSTRAP.recruiting.schedule);\n  (() => {\n    const g = document.getElementById('gantt')", "recruiting schedule seam");
clientScript = replaceSection(clientScript, "  const ME = '김준형';", "  const isAdmin =", "  const ME = BOOTSTRAP.session?.id || '';\n", "fake profile identity");
clientScript = clientScript.replace("(isAdmin() || p.name === ME)", "(isAdmin() || p.id === ME || p.userId === ME)");
clientScript = replaceSection(clientScript, "  /* ===== 내 정보 수정 (시안):", "  /* 가입 승인", "  function isAdmin() { return document.body.classList.contains('is-admin'); }\n  function canEdit(p) { return !!BOOTSTRAP.session && (isAdmin() || p.id === BOOTSTRAP.session.id || p.userId === BOOTSTRAP.session.id); }\n  const allExec = () => Object.values(EXEC).flat();\n", "profile editor mock state");
clientScript = replaceSection(clientScript, "  const APPLY = [", "  let apF =", "  const APPLY = BOOTSTRAP.applications || [];\n", "application fixture data");
clientScript = replaceOnce(clientScript, "apBody.addEventListener('click', e => { const b = e.target.closest('[data-ap]'); if (!b) return; APPLY.find(a => a.id === b.dataset.id).s = b.dataset.ap; renderAp(); });", "// Approvals persist through the authorized admin API adapter.", "mock approval update");
clientScript = replaceSection(clientScript, "  const RPT = [", "  let rptTeam =", "  const RPT = BOOTSTRAP.reports || [];\n", "report fixture data");
clientScript = replaceSection(clientScript, "  const IV = [", "  let ivT =", "  const IV = BOOTSTRAP.interviews || [];\n", "interview fixture data");
clientScript = replaceSection(clientScript, "  const CASES = [", "  const CS_WHO =", "  const CASES = BOOTSTRAP.cases || [];\n", "case study fixture data");
clientScript = replaceSection(clientScript, "  const CS_WHO =", "  const whoText =", "  const CS_WHO = [];\n", "case study placeholder presenters");
clientScript = clientScript.replace("  CASES.forEach(c => c.by = whoText());", "  // Presenter names are supplied by the protected bootstrap.");
clientScript = replaceSection(clientScript, "  const SCH = [", "  const ymd =", "  const SCH = BOOTSTRAP.schedule || [];\n  const SCH_TODAY = new Date().toISOString().slice(0, 10), SCH_LABEL = { cs: 'Case Study', all: '학회 공통', Derivatives: 'Derivatives', Quant: 'Quant', IBD: 'IBD', Research: 'Research' };\n  let schY = new Date().getFullYear(), schM = new Date().getMonth(), schF = 'all', schSel = null;\n", "schedule fixture data");
clientScript = replaceSection(clientScript, "  /* v82 시안 전용: 지원서", "  /* ===== LOUNGE 공용 검색 목록", "  // Original downloads retain their authored backend hrefs.\n", "fake file downloads");
clientScript = replaceSection(clientScript, "  /* ===== 로그인 · 찾기", "  /* ===== 회원가입", "", "auth mock handlers");
clientScript = replaceSection(clientScript, "  /* ===== 회원가입", "  /* v87 (사용자): 로그아웃", "", "signup mock handler");
clientScript = replaceSection(clientScript, "  /* v87 (사용자): 로그아웃", "  window.__edReady", "", "logout mock handler");
clientScript = replaceOnce(clientScript, "  window.__edReady = true; apply();", "  window.__edReady = true; apply();\n  installLiveAdapters();", "runtime adapter start");
clientScript = clientScript.replace("  window.__edReady = true; apply();", "  window.__edReady = true; apply();");
clientScript = clientScript.replace("rptBody.querySelectorAll('a[href^=\"/\"]:not([data-pdf])').forEach(a => a.setAttribute('href', '#' + a.getAttribute('href')));", "// Report links retain their real routes.");
clientScript = replaceOnce(clientScript, "rptBody.addEventListener('change', e => { const s = e.target.closest('.rpt-scope'); if (!s) return; RPT.find(r => r.no === +s.dataset.no).scope = s.value; renderRpt(); });", "// Visibility changes persist through the admin API adapter.", "mock report visibility update");
clientScript = clientScript.replace(/#\/(?=[a-z])/g, "/");
clientScript = clientScript.replaceAll("\${c.org}", "\${escapeSource(c.org)}");
clientScript = clientScript.replaceAll("\${p.photo}", "\${escapeSource(p.photo)}");
clientScript = clientScript.replaceAll("\${p.name}", "\${escapeSource(p.name)}");
clientScript = clientScript.replaceAll("\${p.role}", "\${escapeSource(p.role)}");
clientScript = clientScript.replaceAll("\${p.dept || '학과 · 학번'}", "\${escapeSource(p.dept || '학과 · 학번')}");
clientScript = clientScript.replaceAll("\${p.dept || ''}", "\${escapeSource(p.dept || '')}");
clientScript = clientScript.replaceAll('data-who="\${escapeSource(p.name)}"', 'data-who="\${escapeSource(p.id)}"');
clientScript = clientScript.replaceAll('href="/member/edit"', 'href="/member/edit?profile=\${encodeURIComponent(p.id)}"');
clientScript = clientScript.replaceAll("\${r.team}", "\${escapeSource(r.team)}");
clientScript = clientScript.replaceAll("\${r.co}", "\${escapeSource(r.co)}");
clientScript = clientScript.replaceAll("\${r.title}", "\${escapeSource(r.title)}");
clientScript = clientScript.replaceAll("\${r.at}", "\${escapeSource(r.at)}");
clientScript = clientScript.replaceAll("\${r.type}", "\${escapeSource(r.type)}");
clientScript = clientScript.replaceAll("\${r.topic}", "\${escapeSource(r.topic)}");
clientScript = clientScript.replaceAll("\${h.y}", "\${escapeSource(h.y)}");
clientScript = clientScript.replaceAll("\${t}", "\${escapeSource(t)}");
clientScript = clientScript.replaceAll("\${n}", "\${escapeSource(n)}");
clientScript = clientScript.replaceAll("\${r.k}", "\${escapeSource(r.k)}");
clientScript = clientScript.replaceAll("\${r.note}", "\${escapeSource(r.note)}");
clientScript = clientScript.replaceAll("\${r}", "\${escapeSource(r)}");
clientScript = clientScript.replaceAll("\${s}", "\${escapeSource(s)}");
clientScript = clientScript.replaceAll("\${p.org}", "\${escapeSource(p.org)}");
clientScript = clientScript.replaceAll("\${p.dept}", "\${escapeSource(p.dept)}");
clientScript = clientScript.replaceAll("\${e.w}", "\${escapeSource(e.w)}");
clientScript = clientScript.replaceAll("\${e.who}", "\${escapeSource(e.who)}");
clientScript = replaceOnce(clientScript, "const locked = r.scope === 'member' && !member;", "const locked = r.scope === 'member' && !member, reportId = encodeURIComponent(String(r.id || r.no));", "opaque report identifier");
clientScript = clientScript.replaceAll("\${r.no}", "\${reportId}");
clientScript = clientScript.replace("  CASES.forEach(c => c.by = whoText());", "  // Presenter names are supplied by the protected bootstrap.");
clientScript = clientScript.replace('href="/lounge/interviews"', 'href="/lounge/interviews/\${encodeURIComponent(r.id)}"');
clientScript = clientScript.replace('href="/lounge"', 'href="/lounge/case-study/\${encodeURIComponent(r.id)}"');
clientScript = replaceOnce(clientScript, '<span class="num">${a.id}</span>', '<span class="num">${escapeSource(a.loginId || a.id)}</span>', "human approval login ID");
clientScript = clientScript.replaceAll("${r.gen}기", "${r.gen == null ? '기수 미등록' : r.gen + '기'}");
clientScript = clientScript.replaceAll("${a.gen}기", "${a.gen == null ? '기수 미등록' : a.gen + '기'}");
clientScript = clientScript.replaceAll("${p.gen || n}", "${p.gen ?? n}");
clientScript = replaceOnce(clientScript, "const cnt = t => seen.filter(r => t === 'all' || r.team === t).length;", "const cnt = t => BOOTSTRAP.reportCounts?.[t] ?? seen.filter(r => t === 'all' || r.team === t).length;", "authorized report counts");
for (const field of ["name", "id", "team", "at"]) {
  clientScript = clientScript.replaceAll("${a." + field + "}", "${escapeSource(a." + field + ")}");
}
clientScript = replaceOnce(clientScript, "발표 ${CS_WHO.length}명", "발표 ${(e.presenters || []).length}명", "actual schedule presenter count");
clientScript = replaceOnce(clientScript, "${CS_WHO.map(([t, n]) =>", "${(e.presenters || []).map(([t, n]) =>", "actual schedule presenters");
clientScript = clientScript.replace("new Date().toISOString().slice(0, 10)", "new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)");
clientScript = clientScript.replace("let schY = new Date().getFullYear(), schM = new Date().getMonth()", "let schY = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear(), schM = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCMonth()");
clientScript = clientScript.replace("DOW[dt.getDay()]", "DOW[dt.getUTCDay()]");
const assetsSource = join(sourceDir, "mockup", "img");
const assetOutput = join(outputDir, "mockup", "img");
rmSync(join(outputDir, "mockup"), { recursive: true, force: true });
mkdirSync(join(outputDir, "design-system"), { recursive: true });
cpSync(join(sourceDir, "design-system", "tokens.css"), join(outputDir, "design-system", "tokens.css"));
cpSync(join(sourceDir, "design-system", "components.css"), join(outputDir, "design-system", "components.css"));
writeText(join(outputDir, "mockup", "home.css"), style);
writeText(join(outputDir, "mockup", "home.html"), body);
writeText(join(backDir, "src", "lib", "frontend", "generated", "home.js"), clientScript);
writeText(join(backDir, "src", "lib", "frontend", "generated", "runtime.js"), clientScript + "\n" + liveAdapters);
writeText(join(backDir, "src", "lib", "frontend", "generated", "runtime-source.ts"), "export const runtimeSource = " + JSON.stringify(clientScript + "\n" + liveAdapters) + ";\n");
cpSync(join(backDir, "src", "app", "globals.css"), join(backDir, "public", "legacy", "app", "globals.css"));
cpSync(join(backDir, "src", "styles", "tokens.css"), join(backDir, "public", "legacy", "styles", "tokens.css"));
cpSync(assetsSource, assetOutput, { recursive: true });

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

const files = [
  join(sourceDir, "mockup", "home.html"),
  join(sourceDir, "design-system", "tokens.css"),
  join(sourceDir, "design-system", "components.css"),
  ...listFiles(assetsSource),
];
const manifest = Object.fromEntries(files.map((path) => {
  const sourcePath = relative(sourceDir, path).replaceAll("\\", "/");
  const bytes = readFileSync(path);
  const textAsset = sourcePath.endsWith(".svg") || ["mockup/home.html", "design-system/tokens.css", "design-system/components.css"].includes(sourcePath);
  return [sourcePath, sha256(textAsset ? canonicalText(bytes) : bytes)];
}));
writeText(join(outputDir, "source-sha256.json"), `${JSON.stringify(manifest, null, 2)}\n`);
rmSync(join(backDir, "src", "lib", "frontend", "generated", "source.js"), { force: true });
writeText(join(backDir, "src", "lib", "frontend", "generated", "source.ts"), "export const authoredMarkup = " + JSON.stringify(canonicalText(body)) + ";\n");
console.log("Synced " + files.length + " source assets from Front/design.");
