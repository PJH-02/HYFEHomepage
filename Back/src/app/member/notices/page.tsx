import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
export default async function MemberNoticesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["q", "category", "page"] as const) { const value = first(params[key]); if (value) query.set(key, value); }
  const search = query.toString();
  redirect(`/lounge/notices${search ? `?${search}` : ""}`);
}
