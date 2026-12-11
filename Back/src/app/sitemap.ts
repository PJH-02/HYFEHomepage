import type { MetadataRoute } from "next";
import { PUBLIC_ROUTES } from "@/lib/navigation/site-map";

// 검색엔진용: 대표 주소는 hyfe.co.kr (선규 12/11 — 예전에는 APP_BASE_URL이 vercel.app 주소라 사이트맵이 옛 주소를 가리켰음)
const SITE_URL = "https://hyfe.co.kr";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return PUBLIC_ROUTES.filter((route) => route !== "/login" && route !== "/signup").map((route) => ({
    url: `${SITE_URL}${route === "/" ? "" : route}`,
    lastModified: now,
    changeFrequency: route === "/" || route === "/reports" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : route === "/about" || route === "/recruiting" ? 0.8 : 0.6,
  }));
}
