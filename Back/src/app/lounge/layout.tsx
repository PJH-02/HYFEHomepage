import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";

export default async function LoungeLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=%2Flounge%2Fschedule");
  if (!hasRoleAtLeast(user.role, "MEMBER")) redirect("/login?status=pending");
  return children;
}
