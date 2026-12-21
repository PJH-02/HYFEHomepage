import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import { createSessionToken } from "@/lib/auth/session-token";
import { getSessionUser } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { closeDatabase, query } from "@/lib/db/postgres";
import { saveDemoDatabase } from "@/lib/db/local-store";
import { createSeedDatabase } from "@/lib/db/seed-data";
import { createApplicant, consumeRateLimit, normalizeCareers, normalizeEmail, normalizeTeam, normalizeMemberTeam, validateIntegrationSignup, validNewLoginId } from "@/lib/integration/repository";
import { approveApplicant, completePasswordReset, createResetRequest, createResetToken } from "@/lib/integration/operations";
import { getIntegrationBootstrap } from "@/lib/integration/bootstrap";
import { getPhotoAccess } from "@/lib/integration/profile-photo";
import { validImageSignature } from "@/lib/storage/profile-storage";
import { readProfilePhotoBody, deleteProfilePhoto, validateAndReencodePhoto } from "@/lib/storage/profile-storage";
import { replaceProfilePhoto } from "@/lib/integration/profile-photo";
import { resolveStoragePath } from "@/lib/storage/local-storage";
import { listAdminMembers } from "@/lib/integration/admin-members";

const session = vi.hoisted(() => ({ token: null as string | null }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => session.token ? { value: session.token } : undefined }) }));

const goodSignup = { name: "Lee Member", loginId: "member39", password: "secure1234", passwordConfirm: "secure1234", email: "LEE@EXAMPLE.ORG", team: "IBD", cohort: 39, privacyConsent: true };
const mutationHeaders = { host: "localhost", origin: "http://localhost", "content-type": "application/json" };

async function resetFixture() {
  await query("DELETE FROM schedule_events");
  await query("DELETE FROM member_profiles");
  await query("DELETE FROM password_reset_tokens");
  await query("DELETE FROM request_rate_limits");
  await saveDemoDatabase(createSeedDatabase());
  session.token = null;
}

describe("integration feature validation and persistence", () => {
  beforeAll(async () => { await query("SELECT 1"); }, 120_000);
  afterAll(closeDatabase);
  beforeEach(resetFixture);

  it("grants members interview reading and writing together and revokes both for the existing session", async () => {
    const list = await import("@/app/api/lounge/interviews/route");
    const item = await import("@/app/api/lounge/interviews/[id]/route");
    const legacy = await import("@/app/api/member/interviews/route");
    const grant = await import("@/app/api/admin/users/[id]/role/route");
    const context = { params: Promise.resolve({ id: "post-interview-1" }) };
    const read = () => new Request("http://localhost/api/lounge/interviews");
    const mutation = (method: string) => new Request("http://localhost/api/lounge/interviews", { method, headers: mutationHeaders, body: method === "DELETE" ? undefined : JSON.stringify({ title: "허가된 회원의 면접 후기", content: "작성 내용" }) });
    const grantRequest = (role: string) => new Request("http://localhost/api/admin/users/user-member/role", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ role }) });
    const grantContext = { params: Promise.resolve({ id: "user-member" }) };
    expect((await list.GET(read())).status).toBe(401);
    expect((await item.GET(read(), context)).status).toBe(401);
    session.token = createSessionToken("user-pending", Date.now() + 60_000, 0);
    expect((await list.GET(read())).status).toBe(403);
    expect((await item.GET(read(), context)).status).toBe(403);
    const memberToken = createSessionToken("user-member", Date.now() + 60_000, 0);
    session.token = memberToken;
    expect((await list.GET(read())).status).toBe(403);
    expect((await list.POST(mutation("POST"))).status).toBe(403);
    expect((await grant.POST(grantRequest("INTERVIEW_REVIEWER"), grantContext)).status).toBe(403);
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect((await grant.POST(grantRequest("INTERVIEW_REVIEWER"), grantContext)).status).toBe(200);
    session.token = memberToken;
    const records = await (await list.GET(read())).json();
    expect(records.records).toHaveLength(2);
    expect((await legacy.GET(read())).status).toBe(200);
    expect((await item.GET(read(), context)).status).toBe(200);
    expect(await query("SELECT id FROM audit_logs WHERE actor_id='user-member' AND action='INTERVIEW_VIEWED' AND resource_id='post-interview-1'")).toHaveLength(1);
    const bootstrap = await getIntegrationBootstrap("/lounge/interviews");
    expect(bootstrap.interviews).toHaveLength(2);
    const created = await list.POST(mutation("POST"));
    expect(created.status).toBe(201);
    const createdId = (await created.json()).id;
    const ownContext = { params: Promise.resolve({ id: createdId }) };
    expect((await item.PATCH(mutation("PATCH"), ownContext)).status).toBe(200);
    expect((await item.DELETE(mutation("DELETE"), ownContext)).status).toBe(200);
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect((await grant.POST(grantRequest("MEMBER"), grantContext)).status).toBe(200);
    session.token = memberToken;
    expect((await list.GET(read())).status).toBe(403);
    expect((await item.GET(read(), context)).status).toBe(403);
    expect((await getIntegrationBootstrap("/lounge/interviews")).interviews).toHaveLength(0);
    await query("UPDATE posts SET author_id='user-member' WHERE id='post-interview-1'");
    expect((await list.POST(mutation("POST"))).status).toBe(403);
    expect((await legacy.POST(mutation("POST"))).status).toBe(403);
    expect((await item.PATCH(mutation("PATCH"), context)).status).toBe(403);
    expect((await item.DELETE(mutation("DELETE"), context)).status).toBe(403);
    expect((await query<{ title: string; deleted_at: string | null }>("SELECT title,deleted_at FROM posts WHERE id='post-interview-1'"))[0]).toMatchObject({ title: "자산운용 리서치 인턴 1차 면접 후기", deleted_at: null });
  });

  it("keeps executive service cohort separate and restricts changes to admins", async () => {
    const list = await import("@/app/api/admin/profiles/route");
    const item = await import("@/app/api/admin/profiles/[id]/route");
    const request = (body: Record<string, unknown>, method = "POST") => new Request("http://localhost/api/admin/profiles", { method, headers: mutationHeaders, body: JSON.stringify(body) });
    const profile = { name: "QA 임원", cohort: 37, executiveCohort: 39, team: "QUANT", department: "응용 수학", studentYear: 2024, isExecutive: true, publicConsent: true };
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await list.POST(request(profile))).status).toBe(403);
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    const created = await list.POST(request(profile));
    expect(created.status).toBe(201);
    const { id } = await created.json();
    const context = { params: Promise.resolve({ id }) };
    const read = async () => (await (await item.GET(new Request("http://localhost/api/admin/profiles/id"), context)).json()).profile;
    expect(await read()).toMatchObject({ cohort: 37, executiveCohort: 39, department: "응용 수학", studentYear: 2024 });
    expect((await item.PATCH(request({ name: "QA 임원 수정" }, "PATCH"), context)).status).toBe(200);
    expect((await read()).executiveCohort).toBe(39);
    expect((await read()).studentYear).toBe(2024);
    expect((await item.PATCH(request({ studentYear: null, department: null }, "PATCH"), context)).status).toBe(200);
    expect(await read()).toMatchObject({ studentYear: null, department: null });
    for (const studentYear of ["2024", 1949, new Date().getFullYear() + 1, 2024.5]) {
      expect((await item.PATCH(request({ studentYear }, "PATCH"), context)).status).toBe(400);
    }
    expect(await read()).toMatchObject({ studentYear: null, department: null });
    for (const department of ["<b>학과</b>", "***", "x".repeat(121)]) {
      expect((await item.PATCH(request({ department }, "PATCH"), context)).status).toBe(400);
    }
    for (const value of ["39", -1, 100, 1.5]) expect((await item.PATCH(request({ executiveCohort: value }, "PATCH"), context)).status).toBe(400);
    expect((await item.PATCH(request({ executiveCohort: 0 }, "PATCH"), context)).status).toBe(200);
    expect((await read()).executiveCohort).toBe(0);
    expect((await item.PATCH(request({ executiveCohort: null }, "PATCH"), context)).status).toBe(200);
    expect((await read()).executiveCohort).toBeNull();
    expect((await read()).cohort).toBe(37);
  });

  it("keeps executive designation separate from the homepage ADMIN role", async () => {
    const list = await import("@/app/api/admin/profiles/route");
    const item = await import("@/app/api/admin/profiles/[id]/route");
    const roleOf = async () => (await query<{ role: string }>("SELECT role FROM users WHERE id='user-member'"))[0].role;
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect(await roleOf()).toBe("MEMBER");
    const res = await list.POST(new Request("http://localhost/api/admin/profiles", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ userId: "user-member", name: "일반 회원", cohort: 38, team: "QUANT", isExecutive: true, roleTitle: "39기 퀀트팀장" }) }));
    expect(res.status).toBe(201);
    const { id } = await res.json() as { id: string };
    expect(await roleOf()).toBe("MEMBER");
    const patched = await item.PATCH(new Request(`http://localhost/api/admin/profiles/${id}`, { method: "PATCH", headers: mutationHeaders, body: JSON.stringify({ isExecutive: true, executiveCohort: 38 }) }), { params: Promise.resolve({ id }) });
    expect(patched.status).toBe(200);
    expect(await roleOf()).toBe("MEMBER");
    await query("UPDATE member_profiles SET is_executive=FALSE,role_title=NULL,executive_cohort=NULL WHERE user_id='user-member'");
  });

  it("accepts Case Study without category while body search returns no list excerpts or category filtering", async () => {
    const cases = await import("@/app/api/lounge/case-study/route");
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    const body = {
      title: "Case Study categoryless fixture",
      content: "Body-only needle for a private research summary.",
      presenters: [
        { team: "DERIVATIVES", name: "A" }, { team: "QUANT", name: "B" },
        { team: "IBD", name: "C" }, { team: "RESEARCH", name: "D" },
      ],
    };
    const created = await cases.POST(new Request("http://localhost/api/lounge/case-study", { method: "POST", headers: mutationHeaders, body: JSON.stringify(body) }));
    expect(created.status).toBe(201);
    const { id } = await created.json();
    expect((await query<{ category: string }>("SELECT category FROM posts WHERE id=$1", [id]))[0].category).toBe("case-study");
    const results = await (await cases.GET(new Request("http://localhost/api/lounge/case-study?q=needle&scope=body&category=not-a-real-filter"))).json();
    expect(results.total).toBe(1);
    expect(results.posts[0]).toMatchObject({ content: "", snippet: "", bodyMatch: true });
    expect(results.records[0]).toMatchObject({ body: "", bodyMatch: true, topic: "" });
  }, 30_000);

  it("accepts the authored photo form field for owner and admin uploads", async () => {
    const sharp = (await import("sharp")).default;
    const bytes = await sharp({ create: { width: 3, height: 4, channels: 3, background: "white" } }).png().toBuffer();
    const request = () => { const form = new FormData(); form.set("photo", new File([new Uint8Array(bytes)], "photo.png", { type: "image/png" })); return new Request("http://localhost/api/profile/me/photo", { method: "POST", headers: { host: "localhost", origin: "http://localhost" }, body: form }); };
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    const owner = await import("@/app/api/profile/me/photo/route");
    const response = await owner.POST(request());
    expect(response.status).toBe(200);
    const id = (await response.json()).photoUrl.split("/")[3];
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    const admin = await import("@/app/api/admin/profiles/[id]/photo/route");
    expect((await admin.POST(request(), { params: Promise.resolve({ id }) })).status).toBe(200);
  });

  it("stores an admin photo frame, exposes it as #fit on the photo URL, and clears it when the photo is replaced", async () => {
    const sharp = (await import("sharp")).default;
    const bytes = await sharp({ create: { width: 3, height: 4, channels: 3, background: "white" } }).png().toBuffer();
    const upload = () => { const form = new FormData(); form.set("photo", new File([new Uint8Array(bytes)], "photo.png", { type: "image/png" })); return new Request("http://localhost/api/profile/me/photo", { method: "POST", headers: { host: "localhost", origin: "http://localhost" }, body: form }); };
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    const owner = await import("@/app/api/profile/me/photo/route");
    const id = (await (await owner.POST(upload())).json()).photoUrl.split("/")[3];
    const route = await import("@/app/api/admin/profiles/[id]/photo/route");
    const patch = (frame: unknown) => route.PATCH(new Request("http://localhost/api/admin/profiles/id/photo", { method: "PATCH", headers: mutationHeaders, body: JSON.stringify({ frame }) }), { params: Promise.resolve({ id }) });
    expect((await patch("1.1,0.5,0.3")).status).toBe(403);
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect((await patch("0.9,0.5,0.3")).status).toBe(400);
    expect((await patch("1.2,2,0")).status).toBe(400);
    const saved = await patch("1.1,0.5,0.3");
    expect(saved.status).toBe(200);
    expect((await saved.json()).photoUrl).toBe(`/api/profiles/${id}/photo#fit=1.100,0.500,0.300`);
    const { GET } = await import("@/app/api/profile/me/route");
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await (await GET()).json()).profile.photoUrl).toBe(`/api/profiles/${id}/photo#fit=1.100,0.500,0.300`);
    await owner.POST(upload());
    expect((await query<{ photo_frame: string | null }>("SELECT photo_frame FROM member_profiles WHERE id=$1", [id]))[0].photo_frame).toBeNull();
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect((await patch(null)).status).toBe(200);
  });

  it("returns the owner's photo endpoint and role title without exposing the storage key", async () => {
    await query("INSERT INTO member_profiles(id,user_id,name,role_title,photo_key,created_at,updated_at) VALUES('owner-profile','user-member','일반회원','팀장','profiles/private-photo.jpg',$1,$1)", [new Date().toISOString()]);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    const { GET } = await import("@/app/api/profile/me/route");
    const data = await (await GET()).json();
    expect(data.profile).toMatchObject({ id: "owner-profile", roleTitle: "팀장", photoUrl: "/api/profiles/owner-profile/photo" });
    expect(JSON.stringify(data)).not.toContain("profiles/private-photo.jpg");
  });

  it("updates listed report visibility with current admin permissions and an atomic audit", async () => {
    const route = await import("@/app/api/admin/reports/[id]/visibility/route");
    const request = () => new Request("http://localhost/api/admin/reports/id/visibility", { method: "PATCH", headers: mutationHeaders, body: JSON.stringify({ visibility: "PRIVATE" }) });
    const context = (id: string) => ({ params: Promise.resolve({ id }) });
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await route.PATCH(request(), context("post-public-1"))).status).toBe(403);
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    for (const id of ["post-public-1", "post-team-quant-1"]) {
      expect((await route.PATCH(request(), context(id))).status).toBe(200);
      expect((await query<{ visibility: string }>("SELECT visibility FROM posts WHERE id=$1", [id]))[0].visibility).toBe("PRIVATE");
      expect(await query("SELECT id FROM audit_logs WHERE action='REPORT_VISIBILITY_CHANGED' AND resource_id=$1", [id])).toHaveLength(1);
    }
  }, 30_000);

  it("keeps IBD subcategories, legacy team filters and authorized totals consistent", async () => {
    const route = await import("@/app/api/reports/route");
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    const created = await route.POST(new Request("http://localhost/api/reports", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ title: "IPO report", content: "본문", team: "IBD", subKind: "IPO", subject: "상장회사", cohort: 39, visibility: "PRIVATE" }) }));
    expect(created.status).toBe(200);
    const { post } = await created.json();
    const admin = await (await route.GET(new Request("http://localhost/api/reports?team=IBD&subKind=IPO"))).json();
    expect(admin.records).toEqual(expect.arrayContaining([expect.objectContaining({ id: post.id, kind: "IPO", team: "IBD" })]));
    session.token = null;
    const visitor = await (await route.GET(new Request("http://localhost/api/reports?team=IBD&subKind=IPO"))).json();
    expect(visitor.total).toBe(0);
    expect(visitor.teamCounts.IBD).toBe(admin.teamCounts.IBD - 1);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    const legacy = await (await route.GET(new Request("http://localhost/api/reports?team=Quant"))).json();
    expect(legacy.posts.some((item: {id:string}) => item.id === "post-team-quant-1")).toBe(true);
    const literal = await (await route.GET(new Request("http://localhost/api/reports?q=%25"))).json();
    expect(literal.total).toBe(0);
  }, 30_000);

  it("lets approved members upload team materials into the chosen team board with report metadata", async () => {
    const team = await import("@/app/api/reports/team/route");
    const reports = await import("@/app/api/reports/route");
    const body = { title: "반도체 산업 분석", content: "PDF 첨부 자료", team: "RESEARCH", subKind: "industry", subject: "반도체", cohort: 39, visibility: "PUBLIC" };
    const post = (payload: unknown) => team.POST(new Request("http://localhost/api/reports/team", { method: "POST", headers: mutationHeaders, body: JSON.stringify(payload) }));
    expect((await post(body)).status).toBe(401);
    session.token = createSessionToken("user-pending", Date.now() + 60_000, 0);
    expect((await post(body)).status).toBe(403);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await post({ ...body, team: "UNKNOWN" })).status).toBe(400);
    expect((await post({ ...body, title: "" })).status).toBe(400);
    expect((await post({ ...body, title: "PDF만 올린 자료", content: "", subKind: "", subject: "", cohort: null })).status).toBe(200);
    const created = await post(body);
    expect(created.status).toBe(200);
    const { post: saved } = await created.json();
    const rows = await query<{ board_type: string; team: string; sub_kind: string; subject: string; cohort: number; author_id: string }>("SELECT board_type,team,sub_kind,subject,cohort,author_id FROM posts WHERE id=$1", [saved.id]);
    expect(rows[0]).toEqual({ board_type: "TEAM_RESEARCH_OUTPUT", team: "RESEARCH", sub_kind: "industry", subject: "반도체", cohort: 39, author_id: "user-member" });
    session.token = null;
    const visitor = await (await reports.GET(new Request("http://localhost/api/reports?team=RESEARCH"))).json();
    expect(visitor.posts).toEqual(expect.arrayContaining([expect.objectContaining({ id: saved.id, team: "RESEARCH", boardType: "TEAM_RESEARCH_OUTPUT" })]));
  }, 30_000);

  it("lets the uploader and admins edit team materials, moving the post when the team changes", async () => {
    const team = await import("@/app/api/reports/team/route");
    const item = await import("@/app/api/posts/[id]/route");
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    const created = await team.POST(new Request("http://localhost/api/reports/team", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ title: "운송 산업 리포트", team: "RESEARCH", subKind: "industry", subject: "운송", cohort: 39, visibility: "PUBLIC" }) }));
    expect(created.status).toBe(200);
    const { post } = await created.json();
    const context = { params: Promise.resolve({ id: post.id }) };
    const patch = (body: unknown) => item.PATCH(new Request("http://localhost/api/posts/" + post.id, { method: "PATCH", headers: mutationHeaders, body: JSON.stringify(body) }), context);
    session.token = createSessionToken("user-interview", Date.now() + 60_000, 0);
    expect((await patch({ title: "남의 글 수정" })).status).toBe(403);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await patch({ title: "" })).status).toBe(400);
    expect((await patch({ title: "IPO 딜 분석", team: "IBD", subKind: "IPO", subject: "상장 예정사", cohort: 38, visibility: "PRIVATE" })).status).toBe(200);
    const [row] = await query<{ title: string; board_type: string; team: string; sub_kind: string; subject: string; cohort: number; visibility: string; content: string }>("SELECT title,board_type,team,sub_kind,subject,cohort,visibility,content FROM posts WHERE id=$1", [post.id]);
    expect(row).toEqual({ title: "IPO 딜 분석", board_type: "TEAM_IB_OUTPUT", team: "IBD", sub_kind: "IPO", subject: "상장 예정사", cohort: 38, visibility: "PRIVATE", content: "" });
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect((await patch({ subject: "관리자 수정" })).status).toBe(200);
  }, 30_000);

  it("rejects malformed login values before password hashing", async () => {
    const { POST } = await import("@/app/api/auth/login/route");
    const malformed = new Request("http://localhost/api/auth/login", { method: "POST", headers: mutationHeaders, body: "{" });
    expect((await POST(malformed)).status).toBe(400);
    const oversized = new Request("http://localhost/api/auth/login", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ loginId: "member", password: "x".repeat(129) }) });
    expect((await POST(oversized)).status).toBe(400);
  }, 30_000);

  it("updates only the signed-in account recovery email without changing profile publication", async () => {
    const { PATCH, GET } = await import("@/app/api/auth/me/route");
    const request = () => new Request("http://localhost/api/auth/me", { method: "PATCH", headers: mutationHeaders, body: JSON.stringify({ email: "OWNER@EXAMPLE.ORG", userId: "user-admin", role: "ADMIN" }) });
    expect((await PATCH(request())).status).toBe(401);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await PATCH(request())).status).toBe(200);
    expect((await query<{email:string}>("SELECT email FROM users WHERE id='user-member'"))[0].email).toBe("owner@example.org");
    expect((await query<{email:string|null}>("SELECT email FROM users WHERE id='user-admin'"))[0].email).toBeNull();
    expect(await query("SELECT id FROM member_profiles WHERE user_id='user-member'")).toHaveLength(0);
    const me = await (await GET()).json();
    expect(me.user.emailRegistered).toBe(true);
    expect(me.user.email).toBeUndefined();
    expect(me.user.role).toBe("MEMBER");
  }, 30_000);

  it("preserves legacy interview categories alongside new fields and audits detail reads", async () => {
    session.token = createSessionToken("user-interview", Date.now() + 60_000, 0);
    const create = await import("@/app/api/lounge/interviews/route");
    const response = await create.POST(new Request("http://localhost/api/lounge/interviews", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ title: "면접 후기 제목", content: "실제 후기", category: "research", companyType: "securities-firm", subject: "증권사", department: "리서치", employmentType: "intern", cohort: 0 }) }));
    expect(response.status).toBe(201);
    const { id } = await response.json();
    const item = await import("@/app/api/lounge/interviews/[id]/route");
    const context = { params: Promise.resolve({ id }) };
    expect((await item.PATCH(new Request("http://localhost/api/lounge/interviews/id", { method: "PATCH", headers: mutationHeaders, body: JSON.stringify({ employmentType: "full" }) }), context)).status).toBe(200);
    const data = await (await item.GET(new Request("http://localhost/api/lounge/interviews/id"), context)).json();
    expect(data.post).toMatchObject({ category: "research", companyType: "securities-firm", subject: "증권사", department: "리서치", employmentType: "full", cohort: 0 });
    expect(await query("SELECT id FROM audit_logs WHERE action='INTERVIEW_VIEWED' AND resource_id=$1", [id])).toHaveLength(1);
  }, 30_000);

  it("searches protected full bodies beyond the bootstrap excerpt and keeps literal wildcards literal", async () => {
    const route = await import("@/app/api/lounge/interviews/route");
    await query("UPDATE posts SET content=$1 WHERE id='post-interview-1'", ["x".repeat(3000) + "needle"]);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await route.GET(new Request("http://localhost/api/lounge/interviews?q=needle&scope=b"))).status).toBe(403);
    session.token = createSessionToken("user-interview", Date.now() + 60_000, 0);
    const response = await route.GET(new Request("http://localhost/api/lounge/interviews?q=needle&scope=b"));
    const data = await response.json();
    expect(data.total).toBe(1);
    expect(data.records[0].body).toContain("needle");
    expect(data.records[0].body.length).toBeLessThanOrEqual(360);
    const literal = await (await route.GET(new Request("http://localhost/api/lounge/interviews?q=%25&scope=b"))).json();
    expect(literal.total).toBe(0);
  }, 30_000);

  it("loads every team for members and expands only Monday/Thursday recurring events in the requested month", async () => {
    const now = new Date().toISOString();
    await query("INSERT INTO schedule_events(id,title,starts_at,ends_at,scope,recurrence,created_at,updated_at) VALUES($1,'반복 일정','2026-12-01T10:00:00.000Z','2026-12-01T13:00:00.000Z','QUANT','WEEKLY_MON_THU',$2,$2)", [randomUUID(), now]);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    const { GET } = await import("@/app/api/lounge/schedule/route");
    const response = await GET(new Request("http://localhost/api/lounge/schedule?month=2026-12&scope=QUANT"));
    expect(response.status).toBe(200);
    const { events } = await response.json();
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      const starts = new Date(event.startsAt);
      expect(event.scope).toBe("QUANT");
      expect([1, 4]).toContain(starts.getUTCDay());
      expect(event.startsAt.slice(0, 7)).toBe("2026-12");
      expect(new Date(event.endsAt).getTime() - starts.getTime()).toBe(3 * 60 * 60_000);
    }
  }, 30_000);

  it("bulk-registers schedule rows pasted from Excel", async () => {
    const bulk = await import("@/app/api/admin/schedule/bulk/route");
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    const events = [
      { title: "HYFE CH0", startsAt: "2026-09-03T10:00:00.000Z", endsAt: null, scope: "ALL", recurrence: null },
      { title: "산업 분석 스터디 (1)", startsAt: "2026-09-07T10:00:00.000Z", endsAt: null, scope: "RESEARCH", recurrence: null },
    ];
    const response = await bulk.POST(new Request("http://localhost/api/admin/schedule/bulk", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ events }) }));
    expect(response.status).toBe(201);
    expect((await response.json()).count).toBe(2);
    expect((await query<{ n: string }>("SELECT count(*)::text AS n FROM schedule_events WHERE title IN ('HYFE CH0','산업 분석 스터디 (1)') AND deleted_at IS NULL"))[0].n).toBe("2");
  }, 30_000);

  it("lets admins delete one recurring session date or the whole recurring series", async () => {
    const now = new Date().toISOString(), seriesId = randomUUID();
    await query("INSERT INTO schedule_events(id,title,starts_at,scope,recurrence,created_at,updated_at) VALUES($1,'반복 일정','2026-12-01T10:00:00.000Z','QUANT','WEEKLY_MON_THU',$2,$2)", [seriesId, now]);
    const { GET } = await import("@/app/api/lounge/schedule/route");
    const admin = await import("@/app/api/admin/schedule/route");
    const del = (body: Record<string, unknown>) => admin.DELETE(new Request("http://localhost/api/admin/schedule", { method: "DELETE", headers: mutationHeaders, body: JSON.stringify(body) }));
    const ids = async () => ((await (await GET(new Request("http://localhost/api/lounge/schedule?month=2026-12"))).json()).events as { id: string }[]).map((e) => e.id);
    const before = (await query<{ value: unknown }>("SELECT value FROM site_settings WHERE key='schedule_recurring'"))[0]?.value;
    await query("INSERT INTO site_settings(key,value,updated_at) VALUES('schedule_recurring',$1::jsonb,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ enabled: true, rule: "WEEKLY_MON_THU", time: "19:00", scope: "ALL", title: "정기 세션", startDate: "2026-11-01", endDate: "2026-12-17" }), now]);
    try {
      session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
      expect((await del({ skip: { series: "site", date: "2026-12-07" } })).status).toBe(403);
      session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
      expect((await del({ skip: { series: "x", date: "2026-12-03" } })).status).toBe(400);
      expect((await del({ skip: { series: seriesId, date: "2026-12-03" } })).status).toBe(200);
      expect((await del({ skip: { series: "site", date: "2026-12-07" } })).status).toBe(200);
      let list = await ids();
      expect(list).not.toContain(`recurring-${seriesId}-2026-12-03`);
      expect(list).toContain(`recurring-${seriesId}-2026-12-07`);
      expect(list).not.toContain("site-recurring-2026-12-07");
      expect(list).toContain("site-recurring-2026-12-10");
      expect((await del({ siteRecurring: true })).status).toBe(200);
      list = await ids();
      expect(list.some((id) => id.startsWith("site-recurring-"))).toBe(false);
    } finally {
      await query("DELETE FROM site_settings WHERE key='schedule_skips'");
      if (before === undefined) await query("DELETE FROM site_settings WHERE key='schedule_recurring'");
      else await query("UPDATE site_settings SET value=$1::jsonb WHERE key='schedule_recurring'", [JSON.stringify(before)]);
    }
  }, 30_000);

  it("normalizes allowed signup spellings and rejects unsafe IDs, credentials, cohort, and careers", () => {
    expect(normalizeTeam("Investment Banking")).toBe("IBD");
    expect(normalizeMemberTeam("기업금융")).toBe("CORP_FINANCE");
    expect(normalizeMemberTeam("기업분석")).toBe("CORP_ANALYSIS");
    expect(normalizeMemberTeam("데이터마이닝")).toBe("DATA_MINING");
    expect(normalizeMemberTeam("IBD")).toBe("IBD");
    expect(normalizeTeam("기업금융")).toBeNull();
    expect(normalizeTeam("기업분석")).toBeNull();
    expect(normalizeTeam("데이터마이닝")).toBeNull();
    expect(normalizeEmail(goodSignup.email)).toBe("lee@example.org");
    expect(validateIntegrationSignup(goodSignup, 39)).toEqual([]);
    expect(validNewLoginId("Abcd1234")).toBe(true);
    expect(validNewLoginId("legacy_user_2018")).toBe(false);
    expect(validateIntegrationSignup({ ...goodSignup, cohort: 40, password: "password", team: "OTHER", email: "bad", privacyConsent: false }, 39)).toHaveLength(6);
    expect(validateIntegrationSignup({ ...goodSignup, password: "x".repeat(129), passwordConfirm: "x".repeat(129) }, 39).length).toBeGreaterThan(0);
    expect(normalizeCareers([{ org: "Fund", type: "intern" }])).toEqual([{ org: "Fund", type: "intern" }]);
    expect(normalizeCareers([{ org: "Fund", type: "manager" }])).toBeNull();
  });

  it("checks extension, declared MIME, and image signatures before decoding", () => {
    expect(validImageSignature(Uint8Array.from([0xff, 0xd8, 1, 0xff, 0xd9]), "image/jpeg", "photo.jpg")).toBe(true);
    expect(validImageSignature(Uint8Array.from([0xff, 0xd8, 1, 0xff, 0xd9]), "image/png", "photo.png")).toBe(false);
    expect(validImageSignature(new TextEncoder().encode("<svg></svg>"), "image/svg+xml", "photo.svg")).toBe(false);
  });

  it("bounds photo input, re-encodes valid images, and removes newly stored orphans on DB failure", async () => {
    const tooLarge = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "large.png", { type: "image/png" });
    await expect(validateAndReencodePhoto(tooLarge)).rejects.toThrow(/2MB/);
    const sharp = (await import("sharp")).default;
    const png = await sharp({ create: { width: 3, height: 4, channels: 3, background: "white" } }).png().toBuffer();
    await expect(validateAndReencodePhoto(new File([new Uint8Array([255,216,1,255,217])], "fake.jpg", { type: "image/jpeg" }))).rejects.toThrow();
    const file=new File([png],"member.png",{type:"image/png"});
    const profileId=randomUUID(),now=new Date().toISOString();
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,created_at,updated_at) VALUES($1,'user-member','Member',39,'IBD',$2,$2)",[profileId,now]);
    const key=await replaceProfilePhoto(profileId,"user-member",file);
    const output=await readProfilePhotoBody(key);
    expect(Buffer.isBuffer(output)?output.subarray(0,2):new Uint8Array()).toEqual(Buffer.from([0xff,0xd8]));
    const metadata = await (await import("sharp")).default(output as Buffer).metadata();
    expect([metadata.width, metadata.height]).toEqual([900, 1200]);
    await deleteProfilePhoto(key);
    const missingProfile=randomUUID();
    await expect(replaceProfilePhoto(missingProfile,"user-member",file)).rejects.toThrow(/profile not found/);
    await expect(readdir(resolveStoragePath("private",`profiles/${missingProfile}`))).resolves.toEqual([]);
  });

  it("lists ADMIN-linked users, ordinary members, and standalone profiles without deleted accounts", async () => {
    const now = new Date().toISOString();
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,created_at,updated_at) VALUES($1,'user-admin','Admin Member',39,'IBD',$2,$2)", [randomUUID(), now]);
    await query("INSERT INTO users(id,login_id,password_hash,name,role,cohort,team,created_at,updated_at) VALUES('user-old-admin','oldadmin','x','Old Admin','ADMIN',38,'QUANT',$1,$1)", [now]);
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,created_at,updated_at) VALUES($1,'user-old-admin','Old Admin Profile',38,'QUANT',$2,$2)", [randomUUID(), now]);
    await query("INSERT INTO users(id,login_id,password_hash,name,role,cohort,team,created_at,updated_at) VALUES('user-null-cohort','nullcohort','x','Null Cohort','MEMBER',39,'IBD',$1,$1)", [now]);
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,created_at,updated_at) VALUES($1,'user-null-cohort','Null Cohort',NULL,'IBD',$2,$2)", [randomUUID(), now]);
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,created_at,updated_at) VALUES($1,NULL,'Standalone',37,'RESEARCH',$2,$2)", [randomUUID(), now]);
    await query("INSERT INTO users(id,login_id,password_hash,name,role,deleted_at,created_at,updated_at) VALUES('user-deleted-admin','deletedadmin','x','Deleted Admin','ADMIN',$1,$1,$1)", [now]);
    const members = await listAdminMembers();
    expect(members.some((m) => m.userId === "user-admin" && m.role === "ADMIN")).toBe(true);
    expect(members.some((m) => m.userId === "user-member" && m.role === "MEMBER")).toBe(true);
    expect(members.some((m) => m.userId === "user-old-admin" && m.profileId !== null)).toBe(true);
    expect(members.find((m) => m.userId === "user-null-cohort")?.cohort).toBeNull();
    expect(members.some((m) => m.name === "Standalone" && m.userId === null)).toBe(true);
    expect(members.some((m) => m.userId === "user-deleted-admin")).toBe(false);
  });

  it("atomically consumes reset tokens once, expires old tokens, and revokes prior sessions", async () => {
    await query("UPDATE users SET email=$2,failed_login_count=7,locked_until=$3 WHERE id=$1", ["user-member", "member@example.org", "2099-01-01T00:00:00.000Z"]);
    const token = createResetToken();
    expect(await createResetRequest("member", "member@example.org", token)).toBe("user-member");
    expect(await completePasswordReset(token, "nextPass123")).toBe(true);
    expect(await completePasswordReset(token, "otherPass123")).toBe(false);
    const account = (await query<{ password_hash: string; session_version: number; failed_login_count: number; locked_until: string | null }>("SELECT password_hash,session_version,failed_login_count,locked_until FROM users WHERE id=$1", ["user-member"]))[0];
    expect(verifyPassword("nextPass123", account.password_hash)).toBe(true);
    expect(account).toMatchObject({ session_version: 1, failed_login_count: 0, locked_until: null });
    session.token=createSessionToken("user-member",Date.now()+60_000);
    expect(await getSessionUser()).toBeNull();
    session.token=createSessionToken("user-member",Date.now()+60_000,1);
    expect(await getSessionUser()).toMatchObject({id:"user-member",role:"MEMBER"});
    const expired = createResetToken();
    const { createHash } = await import("node:crypto");
    await query("INSERT INTO password_reset_tokens(id,user_id,token_hash,expires_at,created_at) VALUES($1,$2,$3,$4,$5)", [randomUUID(), "user-member", createHash("sha256").update(expired).digest("hex"), "2000-01-01T00:00:00.000Z", new Date().toISOString()]);
    expect(await completePasswordReset(expired, "thirdPass123")).toBe(false);
  });

  it("links a new account to the admin-made profile of the same name and cohort instead of creating a duplicate", async () => {
    const now = new Date().toISOString();
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,careers,created_at,updated_at) VALUES('admin-made-38',NULL,'정아연',38,'IBD','[{\"org\":\"대신증권\",\"type\":\"intern\"}]'::jsonb,$1,$1)", [now]);
    await createApplicant({ name: "정아연", loginId: "ayeon38", passwordHash: hashPassword("secure1234"), email: "ayeon@example.org", cohort: 38, team: "IBD" });
    const applicant = (await query<{ id: string }>("SELECT id FROM users WHERE login_id='ayeon38'"))[0];
    await approveApplicant("user-admin", applicant.id);
    const rows = await query<{ id: string; user_id: string | null }>("SELECT id,user_id FROM member_profiles WHERE cohort=38 AND name='정아연' AND deleted_at IS NULL");
    expect(rows).toEqual([{ id: "admin-made-38", user_id: applicant.id }]);
  }, 30_000);

  it("stores signup fields, enforces duplicate IDs, and atomically approves/reapproves applicants", async () => {
    const first = { ...goodSignup, loginId: "Fresh39" };
    await createApplicant({ name: first.name, loginId: first.loginId, passwordHash: hashPassword(first.password), email: normalizeEmail(first.email)!, cohort: first.cohort, team: normalizeTeam(first.team)! });
    await expect(createApplicant({ name: first.name, loginId: "fresh39", passwordHash: hashPassword(first.password), email: "other@example.org", cohort: 39, team: "IBD" })).rejects.toThrow();
    const applicant = (await query<{ id: string }>("SELECT id FROM users WHERE lower(login_id)='fresh39'"))[0];
    await query("UPDATE users SET rejected_at=$2,rejected_by='user-admin',rejection_reason='retry' WHERE id=$1", [applicant.id, new Date().toISOString()]);
    expect(await approveApplicant("user-admin", applicant.id)).toMatchObject({ id: applicant.id, role: "MEMBER" });
    expect(await approveApplicant("user-admin", applicant.id)).toMatchObject({ role: "MEMBER" });
    const profile = (await query("SELECT user_id,name,cohort,team FROM member_profiles WHERE user_id=$1", [applicant.id]))[0];
    expect(profile).toMatchObject({ user_id: applicant.id, name: "Lee Member", cohort: 39, team: "IBD" });
    expect((await query("SELECT id FROM member_profiles WHERE user_id=$1", [applicant.id]))).toHaveLength(1);
    const cleared = (await query<{ rejected_at: string | null; rejection_reason: string | null }>("SELECT rejected_at,rejection_reason FROM users WHERE id=$1", [applicant.id]))[0];
    expect(cleared).toEqual({ rejected_at: null, rejection_reason: null });
  });

  it("uses an atomic persisted rate bucket", async () => {
    const key = `feature-test:${randomUUID()}`;
    expect(await consumeRateLimit(key, 2)).toBe(true);
    expect(await consumeRateLimit(key, 2)).toBe(true);
    expect(await consumeRateLimit(key, 2)).toBe(false);
  });

  it("uses uniform find-ID and reset responses without making live mail requests in tests", async () => {
    await query("UPDATE users SET email=$2 WHERE id=$1",["user-member","member@example.org"]);
    const send=vi.spyOn(globalThis,"fetch");
    const findId=await import("@/app/api/auth/find-id/route");
    const reset=await import("@/app/api/auth/password-reset/request/route");
    const matching=await findId.POST(new Request("http://localhost/api/auth/find-id",{method:"POST",headers:mutationHeaders,body:JSON.stringify({name:"일반회원",email:"MEMBER@example.org"})}));
    const missing=await findId.POST(new Request("http://localhost/api/auth/find-id",{method:"POST",headers:mutationHeaders,body:JSON.stringify({name:"nobody",email:"missing@example.org"})}));
    expect(await matching.json()).toEqual(await missing.json());
    const passMatch=await reset.POST(new Request("http://localhost/api/auth/password-reset/request",{method:"POST",headers:mutationHeaders,body:JSON.stringify({loginId:"member",email:"member@example.org"})}));
    const passMissing=await reset.POST(new Request("http://localhost/api/auth/password-reset/request",{method:"POST",headers:mutationHeaders,body:JSON.stringify({loginId:"nobody",email:"missing@example.org"})}));
    expect(await passMatch.json()).toEqual(await passMissing.json());
    expect(send).not.toHaveBeenCalled();send.mockRestore();
  },30_000);

  it("hides pending or revoked profiles and photos until approved, consented members", async () => {
    const profileId = randomUUID(), photoKey = `profiles/${profileId}/${randomUUID()}.jpg`, now = new Date().toISOString();
    await query("UPDATE users SET cohort=39,team='IBD' WHERE id='user-pending'");
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,photo_key,public_consent_at,created_at,updated_at) VALUES($1,'user-pending','Pending',39,'IBD',$2,$3,$3,$3)", [profileId, photoKey, now]);
    expect(await getPhotoAccess(profileId, null)).toBeNull();
    expect((await getIntegrationBootstrap("/member", {}, null)).profiles.some((p) => p.id === profileId)).toBe(false);
    await approveApplicant("user-admin", "user-pending");
    expect(await getPhotoAccess(profileId, null)).toBe(photoKey);
    expect((await getIntegrationBootstrap("/member", {}, null)).profiles.some((p) => p.id === profileId)).toBe(true);
    await query("UPDATE member_profiles SET public_consent_at=NULL WHERE id=$1", [profileId]);
    expect(await getPhotoAccess(profileId, null)).toBeNull();
    await query("UPDATE users SET deleted_at=$1 WHERE id='user-pending'", [now]);
    await query("UPDATE member_profiles SET public_consent_at=$2 WHERE id=$1", [profileId, now]);
    expect(await getPhotoAccess(profileId, null)).toBeNull();
  },30_000);

  it("ignores protected self profile fields while saving whitelisted profile data", async () => {
    const { GET, PATCH } = await import("@/app/api/profile/me/route");
    session.token = createSessionToken("user-pending", Date.now() + 60_000, 0);
    const request = (body: Record<string, unknown>) => new Request("http://localhost/api/profile/me", { method: "PATCH", headers: mutationHeaders, body: JSON.stringify(body) });
    const response = await PATCH(request({ name: "Pending Updated", cohort: 99, role: "ADMIN", department: "경영학부", studentYear: 2024, careers: [{ org: "New Org", type: "intern" }] }));
    expect(response.status).toBe(200);
    const user = (await query<{ name: string; role: string; cohort: number | null; team: string | null }>("SELECT name,role,cohort,team FROM users WHERE id='user-pending'"))[0];
    expect(user).toMatchObject({ name: "Pending Updated", role: "PENDING_USER", cohort: null, team: null });
    const profile = (await query<{ careers: unknown }>("SELECT careers FROM member_profiles WHERE user_id='user-pending'"))[0];
    expect(profile.careers).toEqual([{ org: "New Org", type: "intern" }]);
    expect((await query<{ department: string; student_year: number }>("SELECT department,student_year FROM member_profiles WHERE user_id='user-pending'"))[0]).toMatchObject({ department: "경영학부", student_year: 2024 });
    expect((await (await GET()).json()).profile).toMatchObject({ department: "경영학부", studentYear: 2024 });
    expect((await PATCH(request({ department: "" }))).status).toBe(200);
    expect((await query<{ student_year: number }>("SELECT student_year FROM member_profiles WHERE user_id='user-pending'"))[0].student_year).toBe(2024);
    for (const body of [{ studentYear: new Date().getFullYear() + 1 }, { department: "<img>" }, { department: "***" }, { team: "ADMIN" }]) {
      expect((await PATCH(request(body))).status).toBe(400);
    }
    expect((await PATCH(request({ team: "기업분석" }))).status).toBe(200);
    expect((await query<{ team: string | null }>("SELECT team FROM users WHERE id='user-pending'"))[0].team).toBe("CORP_ANALYSIS");
    expect((await query<{ team: string | null }>("SELECT team FROM member_profiles WHERE user_id='user-pending'"))[0].team).toBe("CORP_ANALYSIS");
    expect((await PATCH(request({ team: "데이터마이닝" }))).status).toBe(200);
    expect((await query<{ team: string | null }>("SELECT team FROM users WHERE id='user-pending'"))[0].team).toBe("DATA_MINING");
    expect((await PATCH(request({ team: null }))).status).toBe(200);
    expect((await query<{ student_year: number; department: string | null }>("SELECT student_year,department FROM member_profiles WHERE user_id='user-pending'"))[0]).toMatchObject({ student_year: 2024, department: null });
    expect((await PATCH(request({ studentYear: null }))).status).toBe(200);
    expect((await query<{ student_year: number | null }>("SELECT student_year FROM member_profiles WHERE user_id='user-pending'"))[0].student_year).toBeNull();
  },30_000);

  it("denies PRIVATE report details, attachment metadata, and report listings to visitors", async () => {
    await query("UPDATE posts SET visibility='PRIVATE' WHERE id='post-public-1'");
    await query("INSERT INTO attachments(id,post_id,storage_key,original_filename,mime_type,file_size,uploaded_by,created_at) VALUES('private-report-file','post-public-1','posts/post-public-1/a.pdf','a.pdf','application/pdf',10,'user-admin',$1)", [new Date().toISOString()]);
    const detail = await import("@/app/api/posts/[id]/route");
    const attachmentList = await import("@/app/api/posts/[id]/attachments/route");
    const reportList = await import("@/app/api/reports/route");
    const context = { params: Promise.resolve({ id: "post-public-1" }) };
    expect((await detail.GET(new Request("http://localhost/api/posts/post-public-1"), context)).status).toBe(403);
    expect((await attachmentList.GET(new Request("http://localhost/api/posts/post-public-1/attachments"), context)).status).toBe(403);
    const visitorList = await reportList.GET(new Request("http://localhost/api/reports"));
    const visitorBody = await visitorList.json();
    expect(visitorBody.posts.some((post: { id: string }) => post.id === "post-public-1")).toBe(false);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await detail.GET(new Request("http://localhost/api/posts/post-public-1"), context)).status).toBe(200);
    expect((await attachmentList.GET(new Request("http://localhost/api/posts/post-public-1/attachments"), context)).status).toBe(200);
  },30_000);

  it("hides member-only reports and the member roster from approved members without public consent", async () => {
    const now = new Date().toISOString();
    await query("UPDATE posts SET visibility='PRIVATE' WHERE id='post-public-1'");
    await query("INSERT INTO users(id,login_id,password_hash,name,role,cohort,team,created_at,updated_at,approved_at) VALUES('user-noconsent','noconsent','x','미동의 회원','MEMBER',39,'IBD',$1,$1,$1)", [now]);
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,created_at,updated_at) VALUES('profile-noconsent','user-noconsent','미동의 회원',39,'IBD',$1,$1)", [now]);
    const detail = await import("@/app/api/posts/[id]/route");
    const attachmentList = await import("@/app/api/posts/[id]/attachments/route");
    const reportList = await import("@/app/api/reports/route");
    const { canViewMemberOnlyContent, isConsentLocked } = await import("@/lib/authorization/member-content");
    const context = { params: Promise.resolve({ id: "post-public-1" }) };
    const listedIds = async () => ((await (await reportList.GET(new Request("http://localhost/api/reports"))).json()).posts as Array<{ id: string }>).map((post) => post.id);

    session.token = createSessionToken("user-noconsent", Date.now() + 60_000, 0);
    let viewer = await getSessionUser();
    expect(viewer?.publicConsent).toBe(false);
    expect(isConsentLocked(viewer)).toBe(true);
    expect((await detail.GET(new Request("http://localhost/api/posts/post-public-1"), context)).status).toBe(403);
    expect((await attachmentList.GET(new Request("http://localhost/api/posts/post-public-1/attachments"), context)).status).toBe(403);
    expect(await listedIds()).not.toContain("post-public-1");
    expect((await getIntegrationBootstrap("/reports", {}, viewer)).reports.some((post) => post.id === "post-public-1")).toBe(false);

    await query("UPDATE member_profiles SET public_consent_at=$1 WHERE id='profile-noconsent'", [now]);
    viewer = await getSessionUser();
    expect(viewer?.publicConsent).toBe(true);
    expect(canViewMemberOnlyContent(viewer)).toBe(true);
    expect((await detail.GET(new Request("http://localhost/api/posts/post-public-1"), context)).status).toBe(200);
    expect((await attachmentList.GET(new Request("http://localhost/api/posts/post-public-1/attachments"), context)).status).toBe(200);
    expect(await listedIds()).toContain("post-public-1");
    expect((await getIntegrationBootstrap("/reports", {}, viewer)).reports.some((post) => post.id === "post-public-1")).toBe(true);

    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect(canViewMemberOnlyContent(await getSessionUser())).toBe(true);
  }, 30_000);

  it("lets admins force-withdraw a member, deleting the account and profile with an audit record", async () => {
    const now = new Date().toISOString();
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,public_consent_at,created_at,updated_at) VALUES('profile-expel','user-member','일반회원',39,'IBD',$1,$1,$1)", [now]);
    const route = await import("@/app/api/admin/users/[id]/route");
    const call = (id: string) => route.DELETE(new Request(`http://localhost/api/admin/users/${id}`, { method: "DELETE", headers: mutationHeaders }), { params: Promise.resolve({ id }) });
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await call("user-pending")).status).toBe(403);
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect((await call("user-admin")).status).toBe(400);
    const res = await call("user-member");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, expelledUserId: "user-member" });
    expect(await query("SELECT id FROM users WHERE id='user-member'")).toHaveLength(0);
    expect(await query("SELECT id FROM member_profiles WHERE user_id='user-member'")).toHaveLength(0);
    expect(await query("SELECT id FROM audit_logs WHERE action='USER_EXPELLED' AND resource_id='user-member'")).toHaveLength(1);
    expect((await call("user-member")).status).toBe(404);
  }, 30_000);

  it("accepts PDF applications from visitors only while recruiting is open and shows them only to admins", async () => {
    const submit = await import("@/app/api/recruiting/applications/route");
    const list = await import("@/app/api/admin/applications/route");
    const fileRoute = await import("@/app/api/admin/applications/[id]/file/route");
    const before = (await query<{ value: unknown }>("SELECT value FROM site_settings WHERE key='recruiting'"))[0]?.value;
    const setStatus = (status: string) => query("INSERT INTO site_settings(key,value,updated_at) VALUES('recruiting',$1::jsonb,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ ...(before as object ?? {}), status, cohort: 40 }), new Date().toISOString()]);
    const pdf = new Uint8Array([...new TextEncoder().encode("%PDF-1.4\n%test\n"), 0x25, 0x25, 0x45, 0x4f, 0x46]);
    const sharp = (await import("sharp")).default;
    const png = new Uint8Array(await sharp({ create: { width: 30, height: 40, channels: 3, background: "white" } }).png().toBuffer());
    const form = (overrides: Record<string, string | File> = {}) => {
      const fd = new FormData();
      const base: Record<string, string | File> = { name: "김지원", email: "Apply@Example.org", phone: "01012345678", department: "경영학부", studentNo: "2025012345", grade: "1", birthDate: "2006-03-02", gender: "F", highSchool: "한양고등학교", military: "NA", careerGoal: "증권사 리서치", graduationExpected: "2030-02", team: "QUANT", privacyConsent: "true", photo: new File([png], "photo.png", { type: "image/png" }), file: new File([pdf], "지원서.pdf", { type: "application/pdf" }) };
      for (const [k, v] of Object.entries({ ...base, ...overrides })) fd.set(k, v);
      return new Request("http://localhost/api/recruiting/applications", { method: "POST", headers: { host: "localhost", origin: "http://localhost" }, body: fd });
    };
    try {
      session.token = null;
      await setStatus("SOON");
      expect((await submit.POST(form())).status).toBe(403);
      await setStatus("OPEN");
      expect((await submit.POST(form({ file: new File([new TextEncoder().encode("hello")], "a.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }) }))).status).toBe(400);
      expect((await submit.POST(form({ file: new File([new TextEncoder().encode("not a pdf")], "fake.pdf", { type: "application/pdf" }) }))).status).toBe(400);
      expect((await submit.POST(form({ military: "MAYBE" }))).status).toBe(400);
      expect((await submit.POST(form({ photo: new File([new TextEncoder().encode("<svg/>")], "x.png", { type: "image/png" }) }))).status).toBe(400);
      await query("DELETE FROM request_rate_limits");   // 위 실패 요청도 IP당 10분 5회 제한에 포함됨
      expect((await submit.POST(form())).status).toBe(201);
      expect((await submit.POST(form({ email: "apply@example.org" }))).status).toBe(409);
      expect((await list.GET()).status).toBe(401);
      session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
      expect((await list.GET()).status).toBe(403);
      session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
      const { applications } = await (await list.GET()).json();
      expect(applications).toHaveLength(1);
      expect(applications[0]).toMatchObject({ cohort: 40, name: "김지원", email: "apply@example.org", phone: "010-1234-5678", studentYear: 2025, studentNo: "2025012345", grade: 1, gender: "F", military: "NA", graduationExpected: "2030-02", doubleMajor: null, team: "QUANT", hasPhoto: true });
      const photoRoute = await import("@/app/api/admin/applications/[id]/photo/route");
      const pic = await photoRoute.GET(new Request("http://localhost/x"), { params: Promise.resolve({ id: applications[0].id }) });
      expect(pic.status).toBe(200);
      expect(pic.headers.get("content-type")).toBe("image/jpeg");
      const opened = await fileRoute.GET(new Request("http://localhost/api/admin/applications/x/file"), { params: Promise.resolve({ id: applications[0].id }) });
      expect(opened.status).toBe(200);
      expect(opened.headers.get("content-type")).toBe("application/pdf");
      expect(new Uint8Array(await opened.arrayBuffer()).slice(0, 5)).toEqual(pdf.slice(0, 5));
      session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
      expect((await fileRoute.GET(new Request("http://localhost/x"), { params: Promise.resolve({ id: applications[0].id }) })).status).toBe(403);
    } finally {
      await query("DELETE FROM recruitment_applications");
      await query("DELETE FROM request_rate_limits");
      if (before === undefined) await query("DELETE FROM site_settings WHERE key='recruiting'");
      else await query("UPDATE site_settings SET value=$1::jsonb WHERE key='recruiting'", [JSON.stringify(before)]);
    }
  }, 30_000);

  it("lets only the author or an admin delete a post", async () => {
    const route = await import("@/app/api/posts/[id]/route");
    const del = (id: string) => route.DELETE(new Request(`http://localhost/api/posts/${id}`, { method: "DELETE", headers: mutationHeaders }), { params: Promise.resolve({ id }) });
    const alive = async (id: string) => (await query("SELECT id FROM posts WHERE id=$1 AND deleted_at IS NULL", [id])).length === 1;
    session.token = null;
    expect((await del("post-team-research-1")).status).toBe(401);
    session.token = createSessionToken("user-interview", Date.now() + 60_000, 0);
    expect((await del("post-team-research-1")).status).toBe(403);
    expect(await alive("post-team-research-1")).toBe(true);
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    expect((await del("post-public-1")).status).toBe(403);
    expect((await del("post-team-research-1")).status).toBe(200);
    expect(await alive("post-team-research-1")).toBe(false);
    session.token = createSessionToken("user-admin", Date.now() + 60_000, 0);
    expect((await del("post-public-1")).status).toBe(200);
    expect(await alive("post-public-1")).toBe(false);
  });

  it("creates, updates, and deletes Case Study schedule links transactionally", async () => {
    const cases = await import("@/app/api/lounge/case-study/route");
    const item = await import("@/app/api/lounge/case-study/[id]/route");
    session.token = createSessionToken("user-member", Date.now() + 60_000, 0);
    const presenters = [{ team: "IBD", name: "A" }, { team: "RESEARCH", name: "B" }, { team: "QUANT", name: "C" }, { team: "DERIVATIVES", name: "D" }];
    const created = await cases.POST(new Request("http://localhost/api/lounge/case-study", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ title: "Case Study", content: "Body", category: "equity", eventDate: "2026-12-03", presenters }) }));
    expect(created.status).toBe(201);
    const { id } = await created.json();
    expect(await query("SELECT id FROM schedule_events WHERE source_post_id=$1", [id])).toHaveLength(1);
    const ctx = { params: Promise.resolve({ id }) };
    const changed = await item.PATCH(new Request("http://localhost/api/lounge/case-study/id", { method: "PATCH", headers: mutationHeaders, body: JSON.stringify({ title: "Updated Case", category: "macro" }) }), ctx);
    expect(changed.status).toBe(200);
    expect((await query<{ title: string; description: string }>("SELECT title,description FROM schedule_events WHERE source_post_id=$1", [id]))[0]).toEqual({ title: "Updated Case", description: "macro" });
    const generic = await (await import("@/app/api/posts/[id]/route")).DELETE(new Request(`http://localhost/api/posts/${id}`, { method: "DELETE", headers: mutationHeaders }), ctx);
    expect(generic.status).toBe(400);
    expect((await query("SELECT id FROM schedule_events WHERE source_post_id=$1 AND deleted_at IS NULL", [id]))).toHaveLength(1);
    const removed = await item.DELETE(new Request("http://localhost/api/lounge/case-study/id", { method: "DELETE", headers: mutationHeaders }), ctx);
    expect(removed.status).toBe(200);
    expect((await query("SELECT id FROM schedule_events WHERE source_post_id=$1 AND deleted_at IS NULL", [id]))).toHaveLength(0);
  });
});
