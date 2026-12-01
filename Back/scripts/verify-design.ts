import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const backDir = resolve(scriptDir, "..");
const repoDir = resolve(backDir, "..");
const sourceDir = join(repoDir, "Front", "design");
const outputDir = join(backDir, "public", "design");
const sourceHtml = readFileSync(join(sourceDir, "mockup", "home.html"), "utf8");
const generatedBody = readFileSync(join(outputDir, "mockup", "home.html"), "utf8");
const runtime = readFileSync(join(backDir, "src", "lib", "frontend", "generated", "runtime.js"), "utf8");
const manifest = JSON.parse(readFileSync(join(outputDir, "source-sha256.json"), "utf8")) as Record<string, string>;
let failures = 0;

function check(condition: boolean, message: string): void {
  if (condition) console.log("PASS " + message);
  else { console.error("FAIL " + message); failures++; }
}

function digest(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function canonicalText(bytes: Buffer | string): string {
  return bytes.toString().replace(/\r\n/g, "\n");
}

function filesBelow(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name);
    return entry.isDirectory() ? filesBelow(child) : [child];
  });
}

const styleMatch = /<style>([\s\S]*?)<\/style>/.exec(sourceHtml);
check(Boolean(styleMatch), "original inline style exists");
if (styleMatch) check(readFileSync(join(outputDir, "mockup", "home.css")).equals(Buffer.from(styleMatch[1])), "authored stylesheet bytes preserved");
check(readFileSync(join(sourceDir, "design-system", "tokens.css")).equals(readFileSync(join(outputDir, "design-system", "tokens.css"))), "token stylesheet bytes preserved");
check(readFileSync(join(sourceDir, "design-system", "components.css")).equals(readFileSync(join(outputDir, "design-system", "components.css"))), "component stylesheet bytes preserved");

let expectedBody = sourceHtml.slice(sourceHtml.indexOf("<body>") + "<body>".length, sourceHtml.indexOf("</body>"));
const prototype = /\s*<aside class="proto" id="proto"[\s\S]*?<\/aside>/.exec(expectedBody)?.[0];
check(Boolean(prototype), "prototype panel source seam exists");
if (prototype) expectedBody = expectedBody.replace(prototype, "");
expectedBody = expectedBody.replace(/\s*<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
expectedBody = expectedBody.replace(/\s*<script\b[^>]*\/?>/gi, "");
expectedBody = expectedBody.replace(/\s*<\/script>/gi, "");
expectedBody = expectedBody.replace(/\s+onsubmit="[^"]*"/gi, "");
expectedBody = expectedBody.replace(/src="img\//g, 'src="/design/mockup/img/');
const selector = '<div class="report-grid" id="reportGrid">';
const gridStart = expectedBody.indexOf(selector);
if (gridStart >= 0) {
  const openEnd = expectedBody.indexOf(">", gridStart) + 1;
  const tags = /<\/?div\b[^>]*>/gi;
  tags.lastIndex = gridStart;
  let depth = 0;
  let match: RegExpExecArray | null;
  let gridEnd = -1;
  while ((match = tags.exec(expectedBody))) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) { gridEnd = tags.lastIndex; break; }
  }
  check(gridEnd >= 0, "home report grid structural seam exists");
  if (gridEnd >= 0) expectedBody = expectedBody.slice(0, openEnd) + expectedBody.slice(gridEnd);
} else check(false, "home report grid structural seam exists");
check(canonicalText(generatedBody) === canonicalText(expectedBody), "authored body tree preserved with only documented bootstrap/resource seams (canonical LF comparison)");

for (const [path, expectedHash] of Object.entries(manifest)) {
  const sourcePath = join(sourceDir, path);
  const outputPath = path.startsWith("mockup/img/")
    ? join(outputDir, path)
    : path === "mockup/home.html" ? sourcePath : join(outputDir, path);
  const sourceBytes = readFileSync(sourcePath);
  const textAsset = path.endsWith(".svg") || ["mockup/home.html", "design-system/tokens.css", "design-system/components.css"].includes(path);
  check(digest(textAsset ? canonicalText(sourceBytes) : sourceBytes) === expectedHash, "canonical source hash " + path);
  if (path.startsWith("mockup/img/")) check(sourceBytes.equals(readFileSync(outputPath)), "copied image bytes " + path);
}

check(!runtime.includes("SAMPLE_DOCX") && !runtime.includes("samplePdf") && !runtime.includes("applicant01"), "fake download and application data removed");
check(!runtime.includes("TAKEN") && !runtime.includes("location.hash = '#/"), "fake authentication and hash routing removed");
check(runtime.includes("installLiveAdapters") && runtime.includes("/api/auth/login"), "live auth adapters generated");
check(!runtime.includes("addEventListener('hashchange'"), "hash route listener removed");
check(filesBelow(join(outputDir, "mockup", "img")).length > 0, "authored image tree copied");

if (failures) process.exitCode = 1;
else console.log("Verified exact authored source preservation.");
