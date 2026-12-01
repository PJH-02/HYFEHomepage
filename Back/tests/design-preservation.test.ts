import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const backDir = process.cwd();
const repoDir = resolve(backDir, "..");
const sourceDir = join(repoDir, "Front", "design");
const publicDir = join(backDir, "public", "design");

function digest(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function canonicalText(bytes: Buffer | string): string {
  return bytes.toString().replace(/\r\n/g, "\n");
}

function imageFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? imageFiles(path) : [path];
  });
}

describe("authored Front preservation", () => {
  it("keeps source CSS and image bytes intact", () => {
    const source = readFileSync(join(sourceDir, "mockup", "home.html"), "utf8");
    const css = /<style>([\s\S]*?)<\/style>/.exec(source)?.[1];
    expect(css).toBeDefined();
    expect(readFileSync(join(publicDir, "mockup", "home.css"))).toEqual(Buffer.from(css!));
    expect(readFileSync(join(sourceDir, "design-system", "tokens.css"))).toEqual(readFileSync(join(publicDir, "design-system", "tokens.css")));
    expect(readFileSync(join(sourceDir, "design-system", "components.css"))).toEqual(readFileSync(join(publicDir, "design-system", "components.css")));

    for (const file of imageFiles(join(sourceDir, "mockup", "img"))) {
      const rel = file.slice(join(sourceDir, "mockup", "img").length + 1);
      expect(digest(readFileSync(join(publicDir, "mockup", "img", rel)))).toBe(digest(readFileSync(file)));
    }
  });

  it("renders the authored body tree with only documented bootstrap seams", () => {
    const source = readFileSync(join(sourceDir, "mockup", "home.html"), "utf8");
    let expected = source.slice(source.indexOf("<body>") + 6, source.indexOf("</body>"));
    const prototype = /\s*<aside class="proto" id="proto"[\s\S]*?<\/aside>/.exec(expected)?.[0];
    expect(prototype).toBeDefined();
    expected = expected.replace(prototype!, "");
    expected = expected.replace(/\s*<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
    expected = expected.replace(/\s*<script\b[^>]*\/?>/gi, "");
    expected = expected.replace(/\s*<\/script>/gi, "");
    expected = expected.replace(/\s+onsubmit="[^"]*"/gi, "");
    expected = expected.replace(/src="img\//g, 'src="/design/mockup/img/');
    const selector = '<div class="report-grid" id="reportGrid">';
    const start = expected.indexOf(selector);
    expect(start).toBeGreaterThanOrEqual(0);
    const openEnd = expected.indexOf(">", start) + 1;
    const tags = /<\/?div\b[^>]*>/gi;
    tags.lastIndex = start;
    let depth = 0;
    let end = -1;
    let match: RegExpExecArray | null;
    while ((match = tags.exec(expected))) {
      depth += match[0].startsWith("</") ? -1 : 1;
      if (depth === 0) { end = tags.lastIndex; break; }
    }
    expect(end).toBeGreaterThanOrEqual(openEnd);
    expected = expected.slice(0, openEnd) + expected.slice(end);
    expect(canonicalText(readFileSync(join(publicDir, "mockup", "home.html"), "utf8"))).toBe(canonicalText(expected));
  });

  it("removes prototype authentication, fake files and hash routing from runtime", () => {
    const runtime = readFileSync(join(backDir, "src", "lib", "frontend", "generated", "runtime.js"), "utf8");
    expect(runtime).not.toContain("SAMPLE_DOCX");
    expect(runtime).not.toContain("samplePdf");
    expect(runtime).not.toContain("applicant01");
    expect(runtime).not.toContain("TAKEN");
    expect(runtime).not.toContain("addEventListener('hashchange'");
    expect(runtime).toContain("installLiveAdapters");
    expect(runtime).toContain("/api/auth/login");
    expect(runtime).toContain("escapeSource");
  });
});
