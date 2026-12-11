const FRONTEND_PATHS = new Set([
  "/", "/about", "/history", "/curriculum", "/alumni", "/member", "/reports", "/recruiting",
  "/login", "/signup", "/find-id", "/find-password", "/reset-password", "/member/edit", "/lounge",
  "/lounge/schedule", "/lounge/interviews", "/lounge/case-study", "/admin", "/admin/profiles",
  "/lounge/notices",
]);

export type AuthoredDetailContext = { basePath: string; requiredRole?: "MEMBER"; label?: string };

export function authoredDetailContext(pathname: string): AuthoredDetailContext | null {
  const path = pathname.replace(/\/$/, "");
  if (/(?:^|\/)(?:new|edit)(?:\/|$)/.test(path)) return null;
  if (/^\/reports\/[^/]+$/.test(path) && !RESERVED.has(path)) return { basePath: "/reports" };
  if (/^\/lounge\/interviews\/[^/]+$/.test(path)) return { basePath: "/lounge/interviews", requiredRole: "MEMBER", label: "면접 후기" };
  if (/^\/lounge\/case-study\/[^/]+$/.test(path)) return { basePath: "/lounge/case-study", requiredRole: "MEMBER", label: "Case Study" };
  if (/^\/lounge\/notices\/[^/]+$/.test(path)) return { basePath: "/lounge/notices", requiredRole: "MEMBER", label: "공지" };
  if (/^\/lounge\/teams\/(?:derivatives|quant|ib|research)\/[^/]+$/.test(path)) return { basePath: "/reports", requiredRole: "MEMBER" };
  return null;
}

export function isFrontendPath(pathname: string): boolean {
  return FRONTEND_PATHS.has(normalizeAuthoredPath(pathname));
}

const RESERVED = new Set(["/reports/industry", "/reports/session", "/reports/recruiting"]);

export function isAuthoredEditorPath(pathname: string): boolean {
  const path = pathname.replace(/\/$/, "") || "/";
  if (RESERVED.has(path)) return false;
  if (path === "/reports/new" || path === "/reports/team/new") return true;
  if (/^\/reports\/[^/]+\/edit$/.test(path)) return !RESERVED.has(path.slice(0, -"/edit".length));
  return path === "/lounge/interviews/new" || /^\/lounge\/interviews\/[^/]+\/edit$/.test(path)
    || path === "/lounge/notices/new" || /^\/lounge\/notices\/[^/]+\/edit$/.test(path)
    || path === "/lounge/case-study/new" || /^\/lounge\/case-study\/[^/]+\/edit$/.test(path);
}

export function normalizeAuthoredPath(pathname: string): string {
  const path = pathname.replace(/\/$/, "") || "/";
  if (RESERVED.has(path)) return path;
  const detail = authoredDetailContext(path);
  if (detail) return detail.basePath;
  if (path === "/reports/new" || path === "/reports/team/new") return "/reports";
  if (/^\/reports\/[^/]+\/edit$/.test(path) && !RESERVED.has(path.slice(0, -"/edit".length))) return "/reports";
  if (path === "/lounge/interviews/new") return "/lounge/interviews";
  if (/^\/lounge\/interviews\/[^/]+\/edit$/.test(path)) return "/lounge/interviews";
  if (path === "/lounge/notices/new" || /^\/lounge\/notices\/[^/]+\/edit$/.test(path)) return "/lounge/notices";
  if (path === "/lounge/case-study/new" || /^\/lounge\/case-study\/[^/]+\/edit$/.test(path)) return "/lounge/case-study";
  if (/\/edit(?:\/|$)/.test(path)) return path;
  if (/^\/reports\/[^/]+$/.test(path)) return "/reports";
  if (/^\/lounge\/interviews\/[^/]+$/.test(path)) return "/lounge/interviews";
  return path;
}

/** Accepts only a safe same-origin path and rejects auth/setup redirect loops. */
export function safeReturnTo(input: unknown, fallback = "/member"): string {
  if (typeof input !== "string" || !input.startsWith("/") || input.startsWith("//") || input.includes("\\") || /[\u0000-\u001f\u007f]/.test(input)) return fallback;
  try {
    const decoded = decodeURIComponent(input);
    if (decoded.startsWith("//") || decoded.includes("\\") || /[\u0000-\u001f\u007f]/.test(decoded)) return fallback;
    const url = new URL(input, "http://hyfe.local");
    if (url.origin !== "http://hyfe.local" || url.pathname === "/login" || url.pathname === "/member/edit" || url.pathname.startsWith("/member/edit/")) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return fallback; }
}

const REPORT_LIST_PARAMS = ["q", "team", "subKind", "category", "page"] as const;
const REPORT_LIST_PARAM_LIMITS: Record<(typeof REPORT_LIST_PARAMS)[number], number> = {
  q: 120,
  team: 32,
  subKind: 32,
  category: 32,
  page: 6,
};

/**
 * Returns a safe same-origin report list return path for detail page back links.
 * Only the exact list pathname is allowed; detail/canonical routes fall back to /reports.
 */
export function safeReportReturnTo(input: unknown): string {
  if (typeof input !== "string") return "/reports";
  if (!input.startsWith("/") || input.startsWith("//")) return "/reports";
  if (input.includes("\\") || /[\u0000-\u001f\u007f]/.test(input)) return "/reports";

  let url: URL;
  try {
    url = new URL(input, "http://hyfe.local");
  } catch {
    return "/reports";
  }
  if (url.origin !== "http://hyfe.local" || url.pathname !== "/reports") return "/reports";

  const safe = new URLSearchParams();
  for (const key of REPORT_LIST_PARAMS) {
    const value = url.searchParams.get(key);
    if (value === null) continue;
    if (key === "page") {
      if (!/^[1-9]\d{0,2}$/.test(value)) continue;
      safe.set(key, String(Number(value)));
      continue;
    }
    const trimmed = value.trim();
    if (!trimmed || /[\u0000-\u001f\u007f\\]/.test(trimmed)) continue;
    safe.set(key, trimmed.slice(0, REPORT_LIST_PARAM_LIMITS[key]));
  }

  const query = safe.toString();
  return query ? `/reports?${query}` : "/reports";
}
