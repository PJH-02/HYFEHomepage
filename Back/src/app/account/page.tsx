import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountEmailForm } from "@/components/auth/AccountEmailForm";
import { getSessionUser } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";

export default async function AccountPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=%2Faccount");
  const account = (await query<{ email: string | null }>("SELECT email FROM users WHERE id=$1 AND deleted_at IS NULL", [user.id]))[0];
  return <main className="section"><div className="narrow"><div className="sectionHeader"><h1>계정 설정</h1><p>{user.name}님의 계정 복구 정보를 관리합니다.</p></div><AccountEmailForm initialEmail={account?.email ?? ""} /><Link className="button secondary" href="/member/edit">프로필 수정</Link></div></main>;
}
