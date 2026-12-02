import { headers } from "next/headers";
import { getIntegrationBootstrap } from "@/lib/integration/bootstrap";
import { mapFrontendBootstrap } from "@/lib/integration/frontend-mapper";
import { getPublicBannerOverrides } from "@/lib/integration/public-content";
export type { FrontendBootstrap, FrontendReport } from "@/lib/integration/frontend-mapper";

export async function getFrontendBootstrap(pathname: string, accessDenied?: string) {
  const { normalizeAuthoredPath } = await import("@/lib/navigation/frontend-paths");
  const params = new URLSearchParams((await headers()).get("x-hyfe-search") ?? "");
  const searchParams = Object.fromEntries(params.entries());
  const [data, bannerOverrides] = await Promise.all([
    getIntegrationBootstrap(pathname, searchParams),
    getPublicBannerOverrides(),
  ]);
  const denial = accessDenied ?? (params.get("status") === "forbidden" ? "이 페이지를 볼 권한이 없습니다." : undefined);
  const result = mapFrontendBootstrap(data, denial);
  result.routePath = normalizeAuthoredPath(pathname);
  result.bannerOverrides = bannerOverrides;
  return result;
}
