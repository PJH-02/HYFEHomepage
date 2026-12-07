import { FrontendPage } from "@/components/frontend/FrontendPage";
import { NoticeBoard } from "@/components/frontend/NoticeBoard";
import { requireRole } from "@/lib/auth/session";
import { listPaginatedPosts } from "@/lib/db/post-repository";

export const dynamic = "force-dynamic";
type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
export default async function NoticesPage({ searchParams }: { searchParams: Promise<Params> }) {
  let user: Awaited<ReturnType<typeof requireRole>>;
  try { user = await requireRole("MEMBER"); } catch { return <FrontendPage />; }
  const params = await searchParams;
  const q = first(params.q).trim().slice(0, 120);
  const category = first(params.category).trim().slice(0, 32);
  const requested = Number(first(params.page));
  const page = Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : 1;
  const result = await listPaginatedPosts({ boardType: "MEMBER_NOTICE", q, category, page, pageSize: 10 });
  return <FrontendPage article={<NoticeBoard result={result} query={q} category={category} page={result.page} isAdmin={user.role === "ADMIN"} />} />;
}
