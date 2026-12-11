import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/member/edit", "/lounge/", "/account", "/admin/", "/api/", "/reset-password"],
    },
    sitemap: "https://hyfe.co.kr/sitemap.xml",
    host: "https://hyfe.co.kr",
  };
}
