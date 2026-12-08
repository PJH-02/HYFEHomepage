import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";

async function findFreePort() {
  const probe = createServer();
  await new Promise<void>((resolveListen, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolveListen);
  });
  const address = probe.address();
  if (!address || typeof address === "string") throw new Error("Could not select an available loopback port.");
  await new Promise<void>((resolveClose, reject) => probe.close((error) => error ? reject(error) : resolveClose()));
  return address.port;
}

const port = await findFreePort();
const baseUrl = `http://127.0.0.1:${port}`;
const nextBin = resolve("node_modules/next/dist/bin/next");
const server = spawn(process.execPath, [nextBin, "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, HYFE_DB_ADAPTER: "local", HYFE_STORAGE_ADAPTER: "local", AUTH_SECRET: "ci-only-http-smoke-secret", PORT: String(port), HOSTNAME: "127.0.0.1" },
});

let output = "";
let spawnError: Error | undefined;
server.stdout.on("data", (chunk: Buffer) => { output += chunk.toString(); });
server.stderr.on("data", (chunk: Buffer) => { output += chunk.toString(); });
server.on("error", (error) => { spawnError = error; });

async function request(path: string, expectedStatus: number, redirect: RequestRedirect = "follow") {
  const response = await fetch(`${baseUrl}${path}`, { redirect, signal: AbortSignal.timeout(5_000) });
  if (response.status !== expectedStatus) throw new Error(`${path}: expected HTTP ${expectedStatus}, received ${response.status}`);
}

try {
  const deadline = Date.now() + 120_000;
  let ready = false;
  while (Date.now() < deadline) {
    if (spawnError) throw new Error(`Could not start Next server: ${spawnError.message}`);
    if (server.exitCode !== null) throw new Error(`Next server exited early (${server.exitCode}).\n${output}`);
    try {
      const response = await fetch(baseUrl, { redirect: "manual", signal: AbortSignal.timeout(5_000) });
      if (response.status === 200) { ready = true; break; }
    } catch { /* server is not listening yet */ }
    await delay(500);
  }
  if (!ready) throw new Error(`Next server did not become ready within 120 seconds.\n${output}`);
  for (const path of ["/", "/about", "/login", "/reports"]) await request(path, 200);
  await request("/api/member/interviews", 404, "manual");   // 면접 후기 운영 종료(proxy에서 404)
  await request("/api/member/notices", 401, "manual");
  console.log("HTTP smoke PASS: public routes and unauthenticated member API guards.");
} catch (error) {
  console.error(`HTTP smoke FAIL: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  if (server.exitCode === null && server.signalCode === null) {
    server.kill("SIGTERM");
    const closed = new Promise<void>((resolveClose) => server.once("close", () => resolveClose()));
    let timeout: NodeJS.Timeout | undefined;
    await Promise.race([closed, new Promise<void>((resolveTimeout) => { timeout = setTimeout(resolveTimeout, 5_000); timeout.unref(); })]);
    if (timeout) clearTimeout(timeout);
    if (server.exitCode === null && server.signalCode === null) server.kill("SIGKILL");
  }
}
