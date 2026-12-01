import { headers } from "next/headers";
import { getIntegrationBootstrap } from "@/lib/integration/bootstrap";
import { mapFrontendBootstrap } from "@/lib/integration/frontend-mapper";
import { query } from "@/lib/db/postgres";
export type { FrontendBootstrap, FrontendReport } from "@/lib/integration/frontend-mapper";

export async function getFrontendBootstrap(pathname: string, accessDenied?: string) {
  const { normalizeAuthoredPath } = await import("@/lib/navigation/frontend-paths");
  const params = new URLSearchParams((await headers()).get("x-hyfe-search") ?? "");
  const searchParams = Object.fromEntries(params.entries());
  const data = await getIntegrationBootstrap(pathname, searchParams);
  const denial = accessDenied ?? (params.get("status") === "forbidden" ? "이 페이지를 볼 권한이 없습니다." : undefined);
  const result = mapFrontendBootstrap(data, denial);
  result.routePath = normalizeAuthoredPath(pathname);
  result.bannerOverrides = await query<{ pageKey: string; altText: string; overlayOpacity: number }>(
    `SELECT b.page_key AS "pageKey",b.alt_text AS "altText",b.overlay_opacity AS "overlayOpacity"
     FROM banners b WHERE EXISTS (SELECT 1 FROM audit_logs a WHERE a.action='BANNER_UPDATED' AND a.resource_id=b.id)`,
  );
  return result;
}
