import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { canReadBoard } from "@/lib/board-policy/board-policy";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { createSessionToken, verifySessionToken } from "@/lib/auth/session-token";
import { getAttachmentForDownload, getEditablePost, getPublicReadablePost, getReadablePost, listPaginatedPublicReportPosts, listPublicReportPosts } from "@/lib/db/post-repository";
import { saveDemoDatabase } from "@/lib/db/local-store";
import { createSeedDatabase } from "@/lib/db/seed-data";

describe("G005 security metadata", () => {
  it("sets private noindex/no-store headers for member/admin/private APIs", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const headers = await nextConfig.headers!();
    const sources = headers.map((entry) => entry.source);
    expect(sources).toEqual(expect.arrayContaining(["/member/edit/:path*", "/lounge/:path*", "/admin/:path*", "/api/:path*", "/reset-password"]));
    expect(sources).not.toContain("/member/:path*");
    for (const entry of headers) {
      expect(entry.headers).toEqual(expect.arrayContaining([
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
      ]));
    }
  });

  it("robots and sitemap exclude private routes", () => {
    const robotRules = robots().rules as { disallow?: string[] };
    expect(robotRules.disallow).toEqual(expect.arrayContaining(["/member/edit", "/lounge/", "/admin/", "/api/"]));
    expect(robotRules.disallow).not.toContain("/member/");
    const urls = sitemap().map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/member"))).toBe(true);
    expect(urls.some((url) => url.includes("/lounge") || url.includes("/member/edit"))).toBe(false);
    expect(urls.some((url) => url.includes("/admin"))).toBe(false);
  });

  it("denies visitor/pending reads for private board APIs by policy", () => {
    expect(canReadBoard("PUBLIC_REPORT", "VISITOR")).toBe(true);
    expect(canReadBoard("TEAM_IB_OUTPUT", "VISITOR")).toBe(false);
    expect(canReadBoard("TEAM_IB_OUTPUT", "PENDING_USER")).toBe(false);
    expect(canReadBoard("TEAM_IB_OUTPUT", "MEMBER")).toBe(true);
    expect(canReadBoard("INTERVIEW_REVIEW", "MEMBER")).toBe(false);
    expect(canReadBoard("INTERVIEW_REVIEW", "INTERVIEW_REVIEWER")).toBe(true);
  });

  it("rejects forged raw user-id session cookies and tampered/expired tokens", () => {
    const token = createSessionToken("user-admin", 4_000);
    expect(verifySessionToken(token, 3_000)).toBe("user-admin");
    expect(verifySessionToken("user-admin", 3_000)).toBeNull();
    expect(verifySessionToken(token.replace("user-admin", "user-member"), 3_000)).toBeNull();
    expect(verifySessionToken(token, 5_000)).toBeNull();
  });

  it("blocks cross-origin mutations while allowing same-origin and CLI/no-origin local demo requests", () => {
    expect(rejectCrossOriginMutation(new Request("http://localhost:3000/api", { method: "POST", headers: { origin: "http://evil.test", host: "localhost:3000" } }))).not.toBeNull();
    expect(rejectCrossOriginMutation(new Request("http://localhost:3000/api", { method: "POST", headers: { origin: "http://localhost:3000", host: "localhost:3000" } }))).toBeNull();
    expect(rejectCrossOriginMutation(new Request("http://localhost:3000/api", { method: "POST", headers: { host: "localhost:3000" } }))).toBeNull();
  });

  it("prevents cross-route page reads and edit reads for mismatched private board posts", async () => {
    await saveDemoDatabase(createSeedDatabase());
    await expect(getReadablePost({ id: "post-team-ib-1", expectedBoardType: "PUBLIC_REPORT", actorRole: "VISITOR" })).resolves.toBeNull();
    await expect(getReadablePost({ id: "post-interview-1", expectedBoardType: "TEAM_IB_OUTPUT", actorRole: "MEMBER" })).resolves.toBeNull();
    await expect(getReadablePost({ id: "post-team-ib-1", expectedBoardType: "TEAM_IB_OUTPUT", actorRole: "MEMBER" })).resolves.toMatchObject({ id: "post-team-ib-1" });
    await expect(getEditablePost({ id: "post-team-ib-1", expectedBoardType: "TEAM_IB_OUTPUT", actor: { id: "user-pending", role: "PENDING_USER" } })).resolves.toBeNull();
  }, 20_000);

  it("enforces PRIVATE visibility on public reports for legacy detail readers", async () => {
    const database = createSeedDatabase();
    database.posts.find((post) => post.id === "post-public-1")!.visibility = "PRIVATE";
    await saveDemoDatabase(database);

    await expect(getReadablePost({ id: "post-public-1", expectedBoardType: "PUBLIC_REPORT", actorRole: "VISITOR" })).resolves.toBeNull();
    await expect(getReadablePost({ id: "post-public-1", expectedBoardType: "PUBLIC_REPORT", actorRole: "PENDING_USER" })).resolves.toBeNull();
    await expect(getReadablePost({ id: "post-public-1", expectedBoardType: "PUBLIC_REPORT", actorRole: "MEMBER" })).resolves.toMatchObject({ id: "post-public-1", visibility: "PRIVATE" });
    await expect(getPublicReadablePost("post-public-1")).resolves.toBeNull();
    await expect(getAttachmentForDownload({ attachmentId: "att-public-1", actorRole: "VISITOR" })).rejects.toThrow("접근 권한");
    await expect(getAttachmentForDownload({ attachmentId: "att-public-1", actorRole: "PENDING_USER" })).rejects.toThrow("접근 권한");
    await expect(getAttachmentForDownload({ attachmentId: "att-public-1", actorRole: "MEMBER", actorId: "user-member" })).resolves.toMatchObject({ post: { id: "post-public-1" } });
    await expect(listPublicReportPosts()).resolves.not.toEqual(expect.arrayContaining([expect.objectContaining({ id: "post-public-1" })]));
    await expect(listPaginatedPublicReportPosts({})).resolves.toMatchObject({
      posts: expect.not.arrayContaining([expect.objectContaining({ id: "post-public-1" })]),
    });
  }, 20_000);
});
