import { AdminProfileManager, type AdminMemberEntry } from "@/components/frontend/AdminProfileManager";
import { FrontendPage } from "@/components/frontend/FrontendPage";
import { requireRole } from "@/lib/auth/session";
import { listAdminMembers } from "@/lib/integration/admin-members";

export const dynamic = "force-dynamic";

export default async function AdminProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string | string[] }>;
}) {
  const actor = await requireRole("ADMIN");
  const requested = (await searchParams).profile;
  const initialSelectedId = (Array.isArray(requested) ? requested[0] : requested)?.slice(0, 80) ?? null;

  const initialMembers: AdminMemberEntry[] = await listAdminMembers();

  return (
    <FrontendPage
      article={
        <AdminProfileManager
          initialMembers={initialMembers}
          initialSelectedId={initialSelectedId}
          actorId={actor.id}
        />
      }
    />
  );
}
