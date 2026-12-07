import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function MemberNoticeEditAlias({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; redirect(`/lounge/notices/${encodeURIComponent(id)}/edit`); }
