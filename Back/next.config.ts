import type { NextConfig } from "next";

const privateHeaders = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Cache-Control", value: "private, no-store, max-age=0" },
  { key: "Pragma", value: "no-cache" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/**": ["./src/lib/db/migrations/**/*.sql"],
  },
  async redirects() {
    return [
      // 옛 주소(vercel.app) 또는 www 서브도메인으로 들어오면 대표 주소 hyfe.co.kr로 (검색엔진이 같은 사이트를 두 개로 보지 않게). 미리보기 배포 주소는 그대로
      { source: "/:path*", has: [{ type: "host", value: "hyfe-homepage.vercel.app" }], destination: "https://hyfe.co.kr/:path*", permanent: true },
      { source: "/:path*", has: [{ type: "host", value: "www.hyfe.co.kr" }], destination: "https://hyfe.co.kr/:path*", permanent: true },
      ...["teams", "notices", "market", "interviews"].map((section) => ({
        source: `/member/${section}/:path*`,
        destination: `/lounge/${section}/:path*`,
        permanent: true,
      })),
    ];
  },
  async headers() {
    return [
      { source: "/design/mockup/img/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/design/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" }] },
      { source: "/member/edit/:path*", headers: privateHeaders },
      { source: "/lounge/:path*", headers: privateHeaders },
      { source: "/account/:path*", headers: privateHeaders },
      { source: "/admin/:path*", headers: privateHeaders },
      { source: "/api/:path*", headers: privateHeaders },
      { source: "/reset-password", headers: privateHeaders },
      { source: "/reports/new", headers: privateHeaders },
      { source: "/reports/:id/edit", headers: privateHeaders },
    ];
  },
};

export default nextConfig;
