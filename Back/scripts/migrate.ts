import { closeDatabase, isRemoteDatabase, migrateDatabase } from "@/lib/db/postgres";

const adapter = isRemoteDatabase() ? "neon" : "local";
const result = await migrateDatabase();
console.log(`Migrations (${adapter}): applied ${result.applied.length}, skipped ${result.skipped.length}`);
if (result.applied.length > 0) console.log(`Applied: ${result.applied.join(", ")}`);
await closeDatabase();
