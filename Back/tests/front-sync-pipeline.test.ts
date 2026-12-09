import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import vm from "node:vm";
import { afterEach, describe, expect, it } from "vitest";
import { syncDesign, validateDesignContract, verifyDesign } from "../scripts/lib/design-pipeline";

const backDir = process.cwd();
const repoDir = resolve(backDir, "..");
const realSourceDir = join(repoDir, "Front", "design");
const realAdaptersPath = join(backDir, "src", "lib", "frontend", "adapters.js");
const ignoreScriptPath = join(backDir, "scripts", "vercel-ignore-build.sh");
const syncUpstreamScriptPath = join(repoDir, ".github", "scripts", "sync-upstream.sh");

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createIsolatedDesignWorkspace() {
  const root = makeTempDir("hyfe-design-test-");
  const sourceDir = join(root, "Front", "design");
  const outputDir = join(root, "Back", "public", "design");
  const generatedDir = join(root, "Back", "src", "lib", "frontend", "generated");
  const legacyDir = join(root, "Back", "public", "legacy");
  cpSync(realSourceDir, sourceDir, { recursive: true });
  return { root, sourceDir, outputDir, generatedDir, legacyDir };
}

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function initCommitRepo(dir: string) {
  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "user.name", "Test User"]);
  git(dir, ["config", "user.email", "test@example.com"]);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("front sync pipeline", () => {
  it("reflects Front text, CSS, and image additions/modifications into generated outputs", () => {
    const ws = createIsolatedDesignWorkspace();
    const homeHtmlPath = join(ws.sourceDir, "mockup", "home.html");
    const tokensCssPath = join(ws.sourceDir, "design-system", "tokens.css");
    const existingImgPath = join(ws.sourceDir, "mockup", "img", "hero.png");
    const newImgPath = join(ws.sourceDir, "mockup", "img", "custom-banner-test.png");

    let html = readFileSync(homeHtmlPath, "utf8");
    // Anchor must be copy that still exists in the mockup (the old hero sentence was removed in mockup v111).
    const copyAnchor = "정규직 · 인턴십 합격 기관의 업종별 비율입니다.";
    expect(html, `mockup copy anchor missing — pick another sentence from home.html: ${copyAnchor}`).toContain(copyAnchor);
    html = html.replace(copyAnchor, "함께 성장하는 테스트 문구입니다.");
    html = html.replace(":root {", ":root { --hyfe-test-marker: 1px;");
    writeFileSync(homeHtmlPath, html);

    const tokensCss = readFileSync(tokensCssPath, "utf8") + "\n/* test-token-change */\n";
    writeFileSync(tokensCssPath, tokensCss);

    writeFileSync(existingImgPath, Buffer.from("modified-hero-bytes"));
    writeFileSync(newImgPath, Buffer.from("brand-new-image-bytes"));

    const result = syncDesign({
      sourceDir: ws.sourceDir,
      backDir,
      outputDir: ws.outputDir,
      generatedDir: ws.generatedDir,
      legacyDir: ws.legacyDir,
      adaptersPath: realAdaptersPath,
    });
    expect(result.fileCount).toBeGreaterThan(0);

    const verified = verifyDesign({
      sourceDir: ws.sourceDir,
      backDir,
      outputDir: ws.outputDir,
      generatedDir: ws.generatedDir,
      adaptersPath: realAdaptersPath,
    });
    expect(verified.ok).toBe(true);

    const generatedHtml = readFileSync(join(ws.outputDir, "mockup", "home.html"), "utf8");
    const generatedSourceTs = readFileSync(join(ws.generatedDir, "source.ts"), "utf8");
    expect(generatedHtml).toContain("함께 성장하는 테스트 문구입니다.");
    expect(generatedSourceTs).toContain("함께 성장하는 테스트 문구입니다.");

    const generatedCss = readFileSync(join(ws.outputDir, "mockup", "home.css"), "utf8");
    const generatedTokens = readFileSync(join(ws.outputDir, "design-system", "tokens.css"), "utf8");
    expect(generatedCss).toContain("--hyfe-test-marker: 1px;");
    expect(generatedTokens).toContain("/* test-token-change */");

    const copiedNewImg = join(ws.outputDir, "mockup", "img", "custom-banner-test.png");
    expect(existsSync(copiedNewImg)).toBe(true);
    expect(readFileSync(copiedNewImg).equals(Buffer.from("brand-new-image-bytes"))).toBe(true);
    expect(readFileSync(join(ws.outputDir, "mockup", "img", "hero.png")).equals(Buffer.from("modified-hero-bytes"))).toBe(true);

    const manifest = JSON.parse(readFileSync(join(ws.outputDir, "source-sha256.json"), "utf8")) as Record<string, string>;
    expect(manifest["mockup/img/custom-banner-test.png"]).toBeDefined();
  });

  it("fails with descriptive errors when required functional DOM contracts are deleted", () => {
    const ws = createIsolatedDesignWorkspace();
    const homeHtmlPath = join(ws.sourceDir, "mockup", "home.html");
    let html = readFileSync(homeHtmlPath, "utf8");

    html = html
      .replace('id="signupForm"', 'id="removedSignupForm"')
      .replace('id="suIdCheck"', 'id="removedIdCheck"')
      .replace('data-pw="suPw"', 'data-removed-pw="suPw"')
      .replace('id="loginForm"', 'id="removedLoginForm"')
      .replace('id="rptBody"', 'id="removedRptBody"');
    writeFileSync(homeHtmlPath, html);

    const contract = validateDesignContract(html);
    expect(contract.ok).toBe(false);
    expect(contract.errors.some((e) => e.includes('id="signupForm"'))).toBe(true);
    expect(contract.errors.some((e) => e.includes('id="suIdCheck"'))).toBe(true);
    expect(contract.errors.some((e) => e.includes('[data-pw="suPw"]'))).toBe(true);
    expect(contract.errors.some((e) => e.includes('id="loginForm"'))).toBe(true);
    expect(contract.errors.some((e) => e.includes('id="rptBody"'))).toBe(true);

    expect(() =>
      syncDesign({
        sourceDir: ws.sourceDir,
        backDir,
        outputDir: ws.outputDir,
        generatedDir: ws.generatedDir,
        legacyDir: ws.legacyDir,
        adaptersPath: realAdaptersPath,
      }),
    ).toThrow(/DOM contract check failed/);
  });

  it("strips prototype handlers so live API handlers are never duplicated", () => {
    const ws = createIsolatedDesignWorkspace();
    syncDesign({
      sourceDir: ws.sourceDir,
      backDir,
      outputDir: ws.outputDir,
      generatedDir: ws.generatedDir,
      legacyDir: ws.legacyDir,
      adaptersPath: realAdaptersPath,
    });

    const homeJs = readFileSync(join(ws.generatedDir, "home.js"), "utf8");
    const runtimeJs = readFileSync(join(ws.generatedDir, "runtime.js"), "utf8");

    expect(homeJs).not.toContain("loginForm.addEventListener");
    expect(homeJs).not.toContain("signupForm.addEventListener");
    expect(homeJs).not.toContain("findIdForm.addEventListener");
    expect(homeJs).not.toContain("findPwForm.addEventListener");
    expect(homeJs).not.toContain("SAMPLE_DOCX");
    expect(homeJs).not.toContain("samplePdf");
    expect(homeJs).toContain("function profileEditHref(p)");
    expect(homeJs).toContain("'/lounge/notices': ['is-sch', 'schHero', 'schPageTitle', '공지']");

    expect(runtimeJs.match(/\/api\/auth\/login/g)?.length).toBe(1);
    expect(runtimeJs.match(/\/api\/auth\/signup/g)?.length).toBe(1);
    expect(runtimeJs).toContain("installLiveAdapters();");
    expect(() => new vm.Script(homeJs, { filename: "home.js" })).not.toThrow();
    expect(() => new vm.Script(runtimeJs, { filename: "runtime.js" })).not.toThrow();
  });
});

describe("vercel-ignore-build.sh", () => {
  it("triggers builds for Front-only and Back-only changes, skips docs-only, and builds on missing SHA", () => {
    const repo = makeTempDir("hyfe-ignore-test-");
    mkdirSync(join(repo, "Front"), { recursive: true });
    mkdirSync(join(repo, "Back"), { recursive: true });
    mkdirSync(join(repo, "docs"), { recursive: true });
    writeFileSync(join(repo, "Front", "index.html"), "v1\n");
    writeFileSync(join(repo, "Back", "app.ts"), "v1\n");
    writeFileSync(join(repo, "docs", "note.md"), "v1\n");

    initCommitRepo(repo);
    git(repo, ["add", "."]);
    git(repo, ["commit", "-m", "initial"]);
    const baseSha = git(repo, ["rev-parse", "HEAD"]);

    writeFileSync(join(repo, "Front", "index.html"), "v2\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-m", "front only"]);
    const frontSha = git(repo, ["rev-parse", "HEAD"]);

    writeFileSync(join(repo, "Back", "app.ts"), "v2\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-m", "back only"]);
    const backSha = git(repo, ["rev-parse", "HEAD"]);

    writeFileSync(join(repo, "docs", "note.md"), "v2\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-m", "docs only"]);
    const docsSha = git(repo, ["rev-parse", "HEAD"]);

    const runIgnore = (prev: string, curr: string) =>
      spawnSync("bash", [ignoreScriptPath], {
        cwd: join(repo, "Back"),
        env: {
          ...process.env,
          VERCEL_GIT_PREVIOUS_SHA: prev,
          VERCEL_GIT_COMMIT_SHA: curr,
        },
        encoding: "utf8",
      });

    expect(runIgnore(baseSha, frontSha).status).toBe(1);
    expect(runIgnore(frontSha, backSha).status).toBe(1);
    expect(runIgnore(backSha, docsSha).status).toBe(0);
    expect(runIgnore("", docsSha).status).toBe(1);
    expect(runIgnore("0000000000000000000000000000000000000000", docsSha).status).toBe(1);
    expect(runIgnore("deadbeefdeadbeefdeadbeefdeadbeefdeadbeef", docsSha).status).toBe(1);
  });
});

describe("sync-upstream.sh", () => {
  it("handles no_changes, Back-only and Front-only syncs, and idempotent re-runs", () => {
    const root = makeTempDir("hyfe-upstream-sync-");
    const upstreamBare = join(root, "upstream.git");
    const originBare = join(root, "origin.git");
    const upstreamWork = join(root, "upstream-work");
    const forkWork = join(root, "fork-work");

    git(root, ["init", "--bare", upstreamBare]);
    git(root, ["init", "--bare", originBare]);

    mkdirSync(upstreamWork, { recursive: true });
    initCommitRepo(upstreamWork);
    mkdirSync(join(upstreamWork, "Front", "design"), { recursive: true });
    mkdirSync(join(upstreamWork, "Back"), { recursive: true });
    writeFileSync(join(upstreamWork, "Front", "design", "home.html"), "v1\n");
    writeFileSync(join(upstreamWork, "Back", "server.ts"), "upstream-v1\n");
    git(upstreamWork, ["add", "."]);
    git(upstreamWork, ["commit", "-m", "upstream initial"]);
    git(upstreamWork, ["remote", "add", "origin", upstreamBare]);
    git(upstreamWork, ["push", "-u", "origin", "main"]);

    git(root, ["clone", "-b", "main", upstreamBare, forkWork]);
    git(forkWork, ["config", "user.name", "Fork User"]);
    git(forkWork, ["config", "user.email", "fork@example.com"]);
    git(forkWork, ["remote", "set-url", "origin", originBare]);
    git(forkWork, ["push", "-u", "origin", "main"]);

    const runSync = () =>
      spawnSync("bash", [syncUpstreamScriptPath], {
        cwd: forkWork,
        env: {
          ...process.env,
          UPSTREAM_URL: upstreamBare,
          UPSTREAM_BRANCH: "main",
          BASE_BRANCH: "main",
          SYNC_BRANCH: "sync/upstream-main",
          REMOTE_NAME: "origin",
        },
        encoding: "utf8",
      });

    // 1. Upstream matches fork -> no_changes
    const noChanges = runSync();
    expect(noChanges.status).toBe(0);
    expect(noChanges.stdout).toContain("status=no_changes");

    // 2. Upstream updates Back/ only -> synced (Back changes are included)
    writeFileSync(join(upstreamWork, "Back", "server.ts"), "upstream-back-v2\n");
    git(upstreamWork, ["add", "."]);
    git(upstreamWork, ["commit", "-m", "upstream back v2"]);
    git(upstreamWork, ["push", "origin", "main"]);
    const upstreamBackSha = git(upstreamWork, ["rev-parse", "HEAD"]);

    const syncedBack = runSync();
    expect(syncedBack.status).toBe(0);
    expect(syncedBack.stdout).toContain("status=synced");
    expect(syncedBack.stdout).toContain(`upstream_sha=${upstreamBackSha}`);
    expect(readFileSync(join(forkWork, "Back", "server.ts"), "utf8")).toBe("upstream-back-v2\n");

    // 3. Push sync branch and re-run with same upstream -> already_synced (idempotent)
    git(forkWork, ["push", "-u", "origin", "sync/upstream-main"]);
    const rerun = runSync();
    expect(rerun.status).toBe(0);
    expect(rerun.stdout).toContain("status=already_synced");

    // 4. Upstream updates Front/ only -> synced
    writeFileSync(join(upstreamWork, "Front", "design", "home.html"), "front-v2\n");
    git(upstreamWork, ["add", "."]);
    git(upstreamWork, ["commit", "-m", "upstream front v2"]);
    git(upstreamWork, ["push", "origin", "main"]);
    const upstreamFrontSha = git(upstreamWork, ["rev-parse", "HEAD"]);

    const syncedFront = runSync();
    expect(syncedFront.status).toBe(0);
    expect(syncedFront.stdout).toContain("status=synced");
    expect(syncedFront.stdout).toContain(`upstream_sha=${upstreamFrontSha}`);
    expect(readFileSync(join(forkWork, "Front", "design", "home.html"), "utf8")).toBe("front-v2\n");
  });
});
