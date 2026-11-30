import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createSeedDatabase } from "@/lib/db/seed-data";
import { saveDemoDatabase } from "@/lib/db/local-store";
import { closeDatabase, isRemoteDatabase } from "@/lib/db/postgres";

if (isRemoteDatabase()) {
  throw new Error("npm run seed only provisions the local PGlite adapter; refusing to seed a remote database. Use npm run seed:production for Neon.");
}

const pglitePath = process.env.HYFE_PGLITE_PATH?.trim() || "./data/pglite";
const publicRoot = process.env.LOCAL_PUBLIC_STORAGE ?? "./storage/public";
const privateRoot = process.env.LOCAL_PRIVATE_STORAGE ?? "./storage/private";

async function touchDemoFile(path: string, contents: string) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, contents, "utf8");
}

await saveDemoDatabase(createSeedDatabase());
await touchDemoFile(`${publicRoot}/reports/demo-report.pdf`, "local demo public report placeholder\n");
await touchDemoFile(`${publicRoot}/recruiting/application-form.pdf`, "local demo application placeholder\n");
await touchDemoFile(`${publicRoot}/recruiting/recruiting-guide.pdf`, "local demo recruiting guide placeholder\n");
await touchDemoFile(`${privateRoot}/teams/ib/demo-team-material.pdf`, "local demo private team material placeholder\n");
await closeDatabase();

console.log(`Seeded local PGlite database at ${pglitePath}`);
console.log("Demo accounts: admin/admin1234, pending/pending1234, member/member1234, interview/interview1234");
console.log("These credentials are local-demo only and must never be used in production.");
