import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "@/lib/auth/password";
import { closeDatabase, query } from "@/lib/db/postgres";
import { saveDemoDatabase } from "@/lib/db/local-store";
import { createSeedDatabase } from "@/lib/db/seed-data";
import { getIntegrationBootstrap } from "@/lib/integration/bootstrap";
import { createApplicant, normalizeEmail, normalizeTeam } from "@/lib/integration/repository";

vi.mock("@/lib/integration/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integration/repository")>();
  return {
    ...actual,
    createApplicant: vi.fn(async (input: Parameters<typeof actual.createApplicant>[0]) => {
      if (input.loginId === "boomuser") throw new Error("raw database detail password=secret-token");
      return actual.createApplicant(input);
    }),
  };
});

const headers = { host: "localhost", origin: "http://localhost", "content-type": "application/json" };
const goodSignup = { name: "이회원", loginId: "newmember39", password: "secure1234", passwordConfirm: "secure1234", email: "newmember39@example.org", team: "IBD", cohort: 39, privacyConsent: true };

async function resetFixture() {
  await query("DELETE FROM request_rate_limits");
  await saveDemoDatabase(createSeedDatabase());
}

function post(body: string, ip: string) {
  return new Request("http://localhost/api/auth/signup", { method: "POST", headers: { ...headers, "x-forwarded-for": ip }, body });
}

describe("signup route feedback and safe failures", () => {
  beforeAll(async () => { await query("SELECT 1"); }, 120_000);
  afterAll(closeDatabase);
  beforeEach(resetFixture);

  it("returns safe 400 feedback with fieldErrors for invalid input", async () => {
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post(JSON.stringify({ ...goodSignup, name: "A", loginId: "bad id", password: "short", passwordConfirm: "nope", email: "bad", cohort: -1, privacyConsent: false }), "10.0.0.1"));
    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload).toMatchObject({ ok: false, message: "입력 내용을 확인하세요." });
    expect(payload.fieldErrors).toMatchObject({
      name: expect.any(String),
      loginId: expect.any(String),
      password: expect.any(String),
      passwordConfirm: expect.any(String),
      email: expect.any(String),
      cohort: expect.any(String),
      privacyConsent: expect.any(String),
    });
    expect(Array.isArray(payload.errors)).toBe(true);
    expect(payload.errors).toContain(payload.fieldErrors.email);
    expect(JSON.stringify(payload)).not.toContain("bad id");
  });

  it("returns a safe 400 message for malformed JSON", async () => {
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post("{", "10.0.0.2"));
    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload).toEqual({ ok: false, message: "요청 형식이 올바르지 않습니다." });
  });

  it("keeps duplicate conflicts as a safe 409 message", async () => {
    const loginId = `dupe${randomUUID().slice(0, 8)}`;
    await createApplicant({ name: goodSignup.name, loginId, passwordHash: hashPassword(goodSignup.password), email: normalizeEmail(`dupe${randomUUID().slice(0, 8)}@example.org`)!, cohort: 39, team: normalizeTeam(goodSignup.team)! });
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post(JSON.stringify({ ...goodSignup, loginId }), "10.0.0.3"));
    expect(response.status).toBe(409);
    const payload = await response.json();
    expect(payload).toEqual({ ok: false, message: "아이디 또는 이메일이 이미 사용 중입니다." });
    expect(JSON.stringify(payload)).not.toContain("raw");
  });

  it("returns a safe 500 for unexpected persistence failures without leaking raw errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post(JSON.stringify({ ...goodSignup, loginId: "boomuser" }), "10.0.0.4"));
    expect(response.status).toBe(500);
    const payload = await response.json();
    expect(payload.ok).toBe(false);
    expect(payload.message).toContain("가입 신청을 처리하지 못했습니다");
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain("raw database detail");
    expect(serialized).not.toContain("secret-token");
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(errorSpy.mock.calls[0])).not.toContain("raw database detail");
    errorSpy.mockRestore();
  });

  it("persists a valid local signup as a pending applicant", async () => {
    const loginId = `valid${randomUUID().slice(0, 8)}`;
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post(JSON.stringify({ ...goodSignup, loginId }), "10.0.0.5"));
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload).toMatchObject({ ok: true, application: { loginId, status: "PENDING" } });
    expect(payload.application.id).toBeTruthy();
    const rows = await query<{ role: string; cohort: number; team: string }>("SELECT role, cohort, team FROM users WHERE lower(login_id)=lower($1)", [loginId]);
    expect(rows[0]).toMatchObject({ role: "PENDING_USER", cohort: 39, team: "IBD" });
  });

  it("stores signup consent privately, applies it on approval, and never renews it after withdrawal", async () => {
    const { POST } = await import("@/app/api/auth/signup/route");
    const consentedId = `consent${randomUUID().slice(0, 7)}`;
    const email = `${consentedId}@example.org`;
    const response = await POST(post(JSON.stringify({ ...goodSignup, loginId: consentedId, email, publicConsent: true }), "10.0.0.61"));
    expect(response.status).toBe(200);
    const user = (await query<{ id: string; signup_public_consent_at: string | null }>("SELECT id,signup_public_consent_at FROM users WHERE login_id=$1", [consentedId]))[0];
    expect(user.signup_public_consent_at).toBeTruthy();
    expect(await query("SELECT id FROM member_profiles WHERE user_id=$1", [user.id])).toHaveLength(0);
    expect((await getIntegrationBootstrap("/member", {}, null)).profiles.some((p) => p.userId === user.id)).toBe(false);
    const { approveApplicant } = await import("@/lib/integration/operations");
    await approveApplicant("user-admin", user.id);
    const created = (await query<{ id: string; public_consent_at: string | null }>("SELECT id,public_consent_at FROM member_profiles WHERE user_id=$1", [user.id]))[0];
    expect(created.public_consent_at).toBeTruthy();
    expect((await query<{ signup_public_consent_at: string | null }>("SELECT signup_public_consent_at FROM users WHERE id=$1", [user.id]))[0].signup_public_consent_at).toBeNull();
    expect((await getIntegrationBootstrap("/member", {}, null)).profiles.some((p) => p.userId === user.id)).toBe(true);
    await query("UPDATE member_profiles SET public_consent_at=NULL WHERE user_id=$1", [user.id]);
    await approveApplicant("user-admin", user.id);
    expect((await query("SELECT id FROM member_profiles WHERE user_id=$1", [user.id]))).toHaveLength(1);
    expect((await query<{ public_consent_at: string | null }>("SELECT public_consent_at FROM member_profiles WHERE user_id=$1", [user.id]))[0].public_consent_at).toBeNull();

    for (const [suffix, consent] of [["false", false], ["omitted", undefined]] as const) {
      const loginId = `pvt${suffix === "false" ? "f" : "o"}${randomUUID().slice(0, 8)}`;
      const body = { ...goodSignup, loginId, email: `${loginId}@example.org`, ...(consent === undefined ? {} : { publicConsent: consent }) };
      expect((await POST(post(JSON.stringify(body), `10.0.0.${suffix === "false" ? 62 : 63}`))).status).toBe(200);
      const privateUser = (await query<{ id: string }>("SELECT id FROM users WHERE login_id=$1", [loginId]))[0];
      expect((await query<{ signup_public_consent_at: string | null }>("SELECT signup_public_consent_at FROM users WHERE id=$1", [privateUser.id]))[0].signup_public_consent_at).toBeNull();
      expect(await query("SELECT id FROM member_profiles WHERE user_id=$1", [privateUser.id])).toHaveLength(0);
    }
    expect((await POST(post(JSON.stringify({ ...goodSignup, loginId: `bad${randomUUID().slice(0, 8)}`, publicConsent: "yes" }), "10.0.0.64"))).status).toBe(400);
  });

  it("claims the single matching legacy profile and preserves its identity and data", async () => {
    const loginId = `claim${randomUUID().slice(0, 8)}`;
    const name = "Claimed Legacy";
    const response = await (await import("@/app/api/auth/signup/route")).POST(post(JSON.stringify({ ...goodSignup, name, loginId, email: `${loginId}@example.org`, publicConsent: true }), "10.0.0.65"));
    expect(response.status).toBe(200);
    const user = (await query<{ id: string }>("SELECT id FROM users WHERE login_id=$1", [loginId]))[0];
    const profileId = randomUUID(), now = new Date().toISOString();
    const photoKey = `profiles/${profileId}/${randomUUID()}.jpg`;
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,department,student_year,careers,role_title,is_executive,executive_cohort,sort_order,photo_key,created_at,updated_at) VALUES($1,NULL,$2,39,'IBD','Finance',2025,$3::jsonb,'VP',TRUE,39,7,$4,$5,$5)", [profileId, name, JSON.stringify([{ org: "Legacy Firm", type: "full" }]), photoKey, now]);
    await (await import("@/lib/integration/operations")).approveApplicant("user-admin", user.id);
    const claimed = (await query<{ id: string; user_id: string; public_consent_at: string | null; department: string; student_year: number; careers: unknown; role_title: string; is_executive: boolean; executive_cohort: number; sort_order: number; photo_key: string }>("SELECT id,user_id,public_consent_at,department,student_year,careers,role_title,is_executive,executive_cohort,sort_order,photo_key FROM member_profiles WHERE user_id=$1", [user.id]))[0];
    expect(claimed).toMatchObject({ id: profileId, user_id: user.id, public_consent_at: expect.any(String), department: "Finance", student_year: 2025, careers: [{ org: "Legacy Firm", type: "full" }], role_title: "VP", is_executive: true, executive_cohort: 39, sort_order: 7 });
    expect(claimed.photo_key).toBe(photoKey);
    expect(await query("SELECT id FROM member_profiles WHERE user_id=$1", [user.id])).toHaveLength(1);
  });

  it.each([false, true])("does not apply signup intent over an already-owned %s profile", async (deleted) => {
    const loginId = `owned${randomUUID().slice(0, 8)}`;
    const response = await (await import("@/app/api/auth/signup/route")).POST(post(JSON.stringify({ ...goodSignup, loginId, email: `${loginId}@example.org`, publicConsent: true }), `10.0.0.${deleted ? 67 : 66}`));
    expect(response.status).toBe(200);
    const user = (await query<{ id: string }>("SELECT id FROM users WHERE login_id=$1", [loginId]))[0];
    const profileId = randomUUID(), now = new Date().toISOString();
    await query("INSERT INTO member_profiles(id,user_id,name,cohort,team,public_consent_at,deleted_at,created_at,updated_at) VALUES($1,$2,$3,39,'IBD',NULL,$4,$5,$5)", [profileId, user.id, goodSignup.name, deleted ? now : null, now]);
    await (await import("@/lib/integration/operations")).approveApplicant("user-admin", user.id);
    const result = (await query<{ id: string; public_consent_at: string | null; deleted_at: string | null }>("SELECT id,public_consent_at,deleted_at FROM member_profiles WHERE user_id=$1", [user.id]))[0];
    expect(result).toEqual({ id: profileId, public_consent_at: null, deleted_at: deleted ? now : null });
    expect((await query<{ signup_public_consent_at: string | null }>("SELECT signup_public_consent_at FROM users WHERE id=$1", [user.id]))[0].signup_public_consent_at).toBeNull();
  });

  it.each([
    ["파생상품", "DERIVATIVES"],
    ["퀀트", "QUANT"],
    ["IBD", "IBD"],
    ["리서치", "RESEARCH"],
    ["기업금융", "CORP_FINANCE"],
    ["기업분석", "CORP_ANALYSIS"],
    ["데이터마이닝", "DATA_MINING"],
  ])("persists the authored signup team %s using its database code", async (team, storedTeam) => {
    const loginId = `team${randomUUID().slice(0, 8)}`;
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post(JSON.stringify({ ...goodSignup, loginId, team, cohort: 0 }), "10.0.1.1"));
    expect(response.status).toBe(200);
    const rows = await query<{ role: string; cohort: number; team: string }>("SELECT role, cohort, team FROM users WHERE login_id=$1", [loginId]);
    expect(rows[0]).toMatchObject({ role: "PENDING_USER", cohort: 0, team: storedTeam });
  });
});
