import { hasRoleAtLeast, type Role } from "@/lib/authorization/roles";

export type AuthoredWriteAction = { href: string; label: string };

export function authoredWriteAction(pathname: string, role: Role | null | undefined): AuthoredWriteAction | null {
  if (!role) return null;
  const approvedMember = hasRoleAtLeast(role, "MEMBER");

  if (pathname === "/reports") {
    if (role === "ADMIN") return { href: "/reports/new", label: "자료 업로드" };
    return approvedMember ? { href: "/reports/team/new", label: "자료 업로드" } : null;
  }

  if (pathname === "/lounge/interviews") {
    return hasRoleAtLeast(role, "INTERVIEW_REVIEWER") ? { href: "/lounge/interviews/new", label: "후기 작성" } : null;
  }

  if (pathname === "/lounge/case-study") {
    return approvedMember ? { href: "/lounge/case-study/new", label: "Case Study 작성" } : null;
  }

  return null;
}
