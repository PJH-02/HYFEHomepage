import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { createSessionToken } from "@/lib/auth/session-token";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getSessionUser } from "@/lib/auth/session";
import { closeDatabase, query, transaction } from "@/lib/db/postgres";
import { runMigrations } from "@/lib/db/migrations";
import { createAdminAccount } from "@/lib/db/user-repository";
import { saveDemoDatabase } from "@/lib/db/local-store";
import { createSeedDatabase } from "@/lib/db/seed-data";

const session = vi.hoisted(() => ({ token: null as string | null }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => session.token ? { value: session.token } : undefined, set: () => undefined }) }));
const headers = { host: "localhost", origin: "http://localhost", "content-type": "application/json" };
const req = (url: string, method: string, body?: unknown) => new Request(`http://localhost${url}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const token = (id: string) => createSessionToken(id, Date.now() + 60_000, 0);

async function reset() {
  await query("DELETE FROM member_profiles");
  await saveDemoDatabase(createSeedDatabase());
  session.token = null;
}

describe("member onboarding, notices, and admin creation", () => {
  beforeAll(async () => { await query("SELECT 1"); }, 120_000);
  afterAll(closeDatabase);
  beforeEach(reset);

  it("backfills only valid existing profiles and leaves public-consent values unchanged", async () => {
    const now = new Date().toISOString();
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,department,public_consent_at,created_at,updated_at) VALUES('valid-backfill','user-member','홍길동',39,'경제학과',NULL,$1,$1)", [now]);
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,department,public_consent_at,created_at,updated_at) VALUES('invalid-backfill','user-admin','A',39,'경제학과',$1,$1,$1)", [now]);
    const sql = await readFile("src/lib/db/migrations/0007_member_onboarding.sql", "utf8");
    await runMigrations(transaction, [{ version: "test_member_onboarding_backfill", sql }]);
    expect((await query<{ profile_completed_at: string | null }>("SELECT profile_completed_at FROM users WHERE id='user-member'"))[0].profile_completed_at).toBeTruthy();
    expect((await query<{ profile_completed_at: string | null }>("SELECT profile_completed_at FROM users WHERE id='user-admin'"))[0].profile_completed_at).toBeNull();
    expect((await query<{ public_consent_at: string | null }>("SELECT public_consent_at FROM member_profiles WHERE id='valid-backfill'"))[0].public_consent_at).toBeNull();
    expect((await query<{ public_consent_at: string | null }>("SELECT public_consent_at FROM member_profiles WHERE id='invalid-backfill'"))[0].public_consent_at).toBe(now);
  });

  it("creates an admin without exposing secrets and rejects case-insensitive/deleted login collisions", async () => {
    const route = await import("@/app/api/admin/users/route");
    session.token = token("user-admin");
    for(const payload of [null,[],"text",7])expect((await route.POST(req("/api/admin/users","POST",payload))).status).toBe(400);
    await query("UPDATE users SET login_id='vat1113' WHERE id='user-admin'");
    const originalAdmin = (await query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id='user-admin'"))[0].password_hash;
    const response = await route.POST(req("/api/admin/users", "POST", { loginId: "hyfeadmin", name: "HYFE 관리자", password: "a-secure-private-password", passwordConfirm: "a-secure-private-password" }));
    expect(response.status).toBe(201);
    const result = await response.json();
    expect(result).toMatchObject({ ok: true, user: { loginId: "hyfeadmin", name: "HYFE 관리자", role: "ADMIN" } });
    expect(JSON.stringify(result)).not.toMatch(/password|hash/i);
    const createdRow = (await query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id=$1", [result.user.id]))[0];
    expect(verifyPassword("a-secure-private-password", createdRow.password_hash)).toBe(true);
    const login = await import("@/app/api/auth/login/route");
    expect(await (await login.POST(req("/api/auth/login", "POST", { loginId: "hyfeadmin", password: "a-secure-private-password" }))).json()).toMatchObject({ user: { loginId: "hyfeadmin", role: "ADMIN", needsProfileSetup: false }, redirectTo: "/admin" });
    expect((await query<{ role: string; password_hash: string }>("SELECT role,password_hash FROM users WHERE id='user-admin'"))[0]).toEqual({ role: "ADMIN", password_hash: originalAdmin });
    const memberHash = (await query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id='user-member'"))[0].password_hash;
    expect((await route.POST(req("/api/admin/users", "POST", { loginId: "MEMBER", name: "Overwrite", password: "a-secure-private-password", passwordConfirm: "a-secure-private-password" }))).status).toBe(409);
    expect((await query<{ role: string; password_hash: string }>("SELECT role,password_hash FROM users WHERE id='user-member'"))[0]).toEqual({ role: "MEMBER", password_hash: memberHash });
    expect(await query("SELECT id FROM member_profiles WHERE user_id=$1", [result.user.id])).toHaveLength(0);
    expect(await query("SELECT id FROM audit_logs WHERE resource_id=$1 AND metadata->>'operation'='ADMIN_ACCOUNT_CREATED'", [result.user.id])).toHaveLength(1);
    expect((await route.POST(req("/api/admin/users", "POST", { loginId: "HYFEADMIN", name: "Other Admin", password: "a-secure-private-password", passwordConfirm: "a-secure-private-password" }))).status).toBe(409);
    await expect(createAdminAccount({ actorId: "user-member", loginId: "staleadmin", name: "Stale Actor", password: "a-secure-private-password" })).rejects.toThrow(/forbidden/);
    const roles = await import("@/app/api/admin/users/[id]/role/route");
    const adminSession = token(result.user.id);
    session.token = adminSession;
    const profiles = await import("@/app/api/profile/me/route");
    expect((await profiles.PATCH(req("/api/profile/me", "PATCH", { completeSetup: true, name: "HYFE 관리자", department: "금융공학" }))).status).toBe(200);
    expect((await roles.POST(req("/api/admin/users/vat1113/role", "POST", { role: "MEMBER" }), { params: Promise.resolve({ id: "user-admin" }) })).status).toBe(200);
    session.token = token("user-admin");
    const adminUsers = await import("@/app/api/admin/users/route");
    expect((await adminUsers.GET()).status).toBe(403);
    expect((await profiles.GET()).status).toBe(200);
    session.token = adminSession;
    expect((await roles.POST(req("/api/admin/users/vat1113/role", "POST", { role: "ADMIN" }), { params: Promise.resolve({ id: "user-admin" }) })).status).toBe(200);
    session.token = token("user-admin");
    expect((await roles.POST(req("/api/admin/users/vat1113/role", "POST", { role: "MEMBER" }), { params: Promise.resolve({ id: "user-admin" }) })).status).toBe(409);
    expect((await roles.POST(req("/api/admin/users/id/role", "POST", { role: "MEMBER" }), { params: Promise.resolve({ id: result.user.id }) })).status).toBe(200);
    session.token = token(result.user.id);
    const notices = await import("@/app/api/lounge/notices/route");
    expect((await notices.GET(req("/api/lounge/notices", "GET"))).status).toBe(200);
    session.token = token("user-admin");
    await query("UPDATE users SET deleted_at=$1 WHERE login_id='hyfeadmin'", [new Date().toISOString()]);
    expect((await route.POST(req("/api/admin/users", "POST", { loginId: "hyfeadmin", name: "Other Admin", password: "a-secure-private-password", passwordConfirm: "a-secure-private-password" }))).status).toBe(409);
  });

  it("requires approved profile setup, preserves marker on ordinary patches, and marks completion atomically", async () => {
    const route = await import("@/app/api/profile/me/route");
    const read = async () => (await route.GET()).json();
    session.token = token("user-member");
    expect(await getSessionUser()).toMatchObject({ needsProfileSetup: true });
    let snapshot = await read();
    expect(snapshot).toMatchObject({ needsProfileSetup: true, profileCompletedAt: null });
    await query("UPDATE users SET password_hash=$1 WHERE id='user-member'", [hashPassword("member-login-password")]);
    const login = await import("@/app/api/auth/login/route");
    const loggedIn = await login.POST(req("/api/auth/login", "POST", { loginId: "member", password: "member-login-password" }));
    expect((await loggedIn.json())).toMatchObject({ user: { needsProfileSetup: true }, redirectTo: "/member/edit?setup=1" });
    // 휴대폰 키보드가 첫 글자를 대문자로 바꿔도 로그인 (아이디는 대소문자 구분 없음)
    expect((await login.POST(req("/api/auth/login", "POST", { loginId: "Member", password: "member-login-password" }))).status).toBe(200);
    expect((await login.POST(req("/api/auth/login", "POST", { loginId: "MEMBER ", password: "member-login-password" }))).status).toBe(200);
    // 폼 제출(페이지 이동) 방식: 쿠키를 심으면서 303으로 이동, 실패하면 로그인 화면으로
    const formLogin = (fields: Record<string, string>) => { const fd = new URLSearchParams(fields); return new Request("http://localhost/api/auth/login", { method: "POST", headers: { host: "localhost", origin: "http://localhost", "content-type": "application/x-www-form-urlencoded" }, body: fd.toString() }); };
    const ok = await login.POST(formLogin({ loginId: "member", password: "member-login-password", keep: "0", next: "/reports" }));
    expect(ok.status).toBe(303);
    expect(ok.headers.get("location")).toBe("http://localhost/member/edit?setup=1&next=%2Freports");
    expect(ok.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    const bad = await login.POST(formLogin({ loginId: "member", password: "wrong-password", keep: "0", next: "//evil.example" }));
    expect(bad.status).toBe(303);
    expect(bad.headers.get("location")).toBe("http://localhost/login?error=credentials&next=%2F");
    expect(bad.headers.get("set-cookie")).toBeNull();
    expect((await route.PATCH(req("/api/profile/me", "PATCH", { completeSetup: true, name: "A", department: "학과" }))).status).toBe(400);
    expect((await query("SELECT profile_completed_at FROM users WHERE id='user-member'"))[0].profile_completed_at).toBeNull();
    expect((await route.PATCH(req("/api/profile/me", "PATCH", { completeSetup: null }))).status).toBe(400);
    await query("UPDATE users SET name='   ' WHERE id='user-member'");
    expect((await route.PATCH(req("/api/profile/me", "PATCH", { completeSetup: true, department: "경제학과" }))).status).toBe(400);
    await query("UPDATE users SET name='Lee Member' WHERE id='user-member'");
    await query("ALTER TABLE users ADD CONSTRAINT test_setup_rollback CHECK (profile_completed_at IS NULL)");
    expect((await route.PATCH(req("/api/profile/me", "PATCH", { completeSetup: true, name: "홍길동", department: "경제학과" }))).status).toBe(400);
    expect(await query("SELECT id FROM member_profiles WHERE user_id='user-member' AND deleted_at IS NULL")).toHaveLength(0);
    expect((await query("SELECT profile_completed_at FROM users WHERE id='user-member'"))[0].profile_completed_at).toBeNull();
    await query("ALTER TABLE users DROP CONSTRAINT test_setup_rollback");
    const done = await route.PATCH(req("/api/profile/me", "PATCH", { completeSetup: true, name: "홍길동", department: "경제학과" }));
    expect(done.status).toBe(200);
    expect(await done.json()).toMatchObject({ ok: true, needsProfileSetup: false });
    snapshot = await read();
    expect(snapshot.needsProfileSetup).toBe(false);
    expect(snapshot.profileCompletedAt).toBeTruthy();
    const marker = snapshot.profileCompletedAt;
    expect((await route.PATCH(req("/api/profile/me", "PATCH", { name: "홍길동 수정" }))).status).toBe(200);
    expect((await query("SELECT profile_completed_at FROM users WHERE id='user-member'"))[0].profile_completed_at).toBe(marker);
    session.token = token("user-pending");
    expect(await getSessionUser()).toMatchObject({ needsProfileSetup: false });
    expect((await read()).needsProfileSetup).toBe(false);
    expect((await route.PATCH(req("/api/profile/me", "PATCH", { completeSetup: true, name: "대기 회원", department: "경제학과" }))).status).toBe(403);
  });

  it("restores only an explicitly submitted owner's deleted profile with clean private defaults", async () => {
    const route = await import("@/app/api/profile/me/route");
    const deletedAt=new Date().toISOString();
    await query("UPDATE users SET cohort=39,team='IBD' WHERE id='user-member'");
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,department,student_year,careers,photo_key,public_consent_at,role_title,is_executive,executive_cohort,sort_order,updated_by,created_at,updated_at,deleted_at) VALUES('deleted-owned-profile','user-member','Old Name',39,'IBD','Old Department',2020,'[{\"secret\":\"old\"}]'::jsonb,'private/old.jpg',$1,'Old Role',TRUE,38,21,'admin-actor',$2,$2,$2)",[deletedAt,deletedAt]);
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,department,created_at,updated_at,deleted_at) VALUES('deleted-other-profile','user-admin','Other',39,'IBD','Other Dept',$1,$1,$1)",[deletedAt]);
    session.token=token("user-member");
    expect((await route.PATCH(req("/api/profile/me","PATCH",{name:"일반 저장"}))).status).toBe(400);
    expect((await query<{deleted_at:string|null}>("SELECT deleted_at FROM member_profiles WHERE id='deleted-owned-profile'"))[0].deleted_at).toBe(deletedAt);
    const response=await route.PATCH(req("/api/profile/me","PATCH",{completeSetup:true,name:"홍길동",department:"경제학과"}));
    expect(response.status).toBe(200);
    expect((await query<{name:string;cohort:number;team:string;department:string;student_year:number|null;careers:unknown;photo_key:string|null;public_consent_at:string|null;role_title:string|null;is_executive:boolean;executive_cohort:number|null;sort_order:number;updated_by:string|null;deleted_at:string|null}>("SELECT name,cohort,team,department,student_year,careers,photo_key,public_consent_at,role_title,is_executive,executive_cohort,sort_order,updated_by,deleted_at FROM member_profiles WHERE id='deleted-owned-profile'"))[0]).toMatchObject({name:"홍길동",cohort:39,team:"IBD",department:"경제학과",student_year:null,careers:[],photo_key:null,public_consent_at:null,role_title:null,is_executive:false,executive_cohort:null,sort_order:0,updated_by:null,deleted_at:null});
    expect((await query<{role:string;profile_completed_at:string|null}>("SELECT role,profile_completed_at FROM users WHERE id='user-member'"))[0]).toMatchObject({role:"MEMBER",profile_completed_at:expect.any(String)});
    expect((await query<{deleted_at:string|null}>("SELECT deleted_at FROM member_profiles WHERE id='deleted-other-profile'"))[0].deleted_at).toBe(deletedAt);
    expect(await query("SELECT id FROM audit_logs WHERE actor_id='user-member' AND action='PROFILE_UPDATED' AND resource_id='user-member'")).toHaveLength(1);
  });

  it("restricts notice mutations at aliases and generic post routes while admins can edit", async () => {
    const legacy = await import("@/app/api/member/notices/route");
    const canonical = await import("@/app/api/lounge/notices/route");
    const item = await import("@/app/api/posts/[id]/route");
    await query("UPDATE posts SET author_id='user-member' WHERE id='post-member-notice-1'");
    session.token = token("user-member");
    expect((await legacy.POST(req("/api/member/notices", "POST", { title: "new", content: "body" }))).status).toBe(403);
    expect((await canonical.POST(req("/api/lounge/notices", "POST", { title: "new", content: "body" }))).status).toBe(403);
    const context = { params: Promise.resolve({ id: "post-member-notice-1" }) };
    expect((await item.PATCH(req("/api/posts/id", "PATCH", { title: "changed" }), context)).status).toBe(403);
    expect((await item.DELETE(req("/api/posts/id", "DELETE"), context)).status).toBe(403);
    session.token = token("user-admin");
    expect((await item.PATCH(req("/api/posts/id", "PATCH", { title: "admin edited" }), context)).status).toBe(200);
  });
});
