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
    return ["teams", "notices", "market", "interviews"].map((section) => ({
      source: `/member/${section}/:path*`,
      destination: `/lounge/${section}/:path*`,
      permanent: true,
    }));
  },
  async headers() {
    return [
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
