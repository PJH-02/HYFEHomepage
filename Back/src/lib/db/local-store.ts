import { EMPTY_DEMO_DATABASE, type DemoDatabase, type PostRecord, type PostVisibility, type UserRecord } from "@/lib/db/schema";
import { isRemoteDatabase } from "@/lib/db/postgres";
import { loadSqlDatabase, resetLocalFixtureDatabase } from "@/lib/db/postgres-store";

export const DEFAULT_DEMO_DB_PATH = "./data/demo-db.json";
const VERCEL_RUNTIME_DEMO_DB_PATH = "/tmp/hyfe-demo-db.json";

export function defaultDemoDbPath(): string {
  return process.env.LOCAL_DB_PATH?.trim() || (process.env.VERCEL ? VERCEL_RUNTIME_DEMO_DB_PATH : DEFAULT_DEMO_DB_PATH);
}

export function cloneEmptyDatabase(): DemoDatabase {
  return structuredClone(EMPTY_DEMO_DATABASE);
}

function defaultVisibilityForPost(boardType: PostRecord["boardType"]): PostVisibility {
  return boardType === "PUBLIC_REPORT" || boardType === "RECRUIT_MATERIAL" ? "PUBLIC" : "PRIVATE";
}

function normalizePostRecord(post: PostRecord): PostRecord {
  const boardType = post.boardType.startsWith("TEAM_") && post.category === "notice" ? "MEMBER_NOTICE" : post.boardType;
  return {
    ...post,
    boardType,
    visibility: post.visibility ?? (boardType.startsWith("TEAM_") && post.category === "session-material" ? "PUBLIC" : defaultVisibilityForPost(boardType)),
    companyType: post.companyType ?? null,
    category: boardType === "MEMBER_NOTICE" && post.category === "notice" ? "general" : post.category,
  };
}

function normalizeDemoDatabase(database: DemoDatabase): DemoDatabase {
  return {
    ...database,
    posts: database.posts.map(normalizePostRecord),
  };
}

export async function loadDemoDatabase(_path = defaultDemoDbPath()): Promise<DemoDatabase> {
  return normalizeDemoDatabase(await loadSqlDatabase());
}

export async function saveDemoDatabase(database: DemoDatabase, _path = defaultDemoDbPath()): Promise<void> {
  if (isRemoteDatabase()) {
    throw new Error("saveDemoDatabase can only reset local/test fixtures; refusing to write to a remote database");
  }
  await resetLocalFixtureDatabase(database);
}

export function assertSingleAdmin(users: UserRecord[]): void {
  const activeAdmins = users.filter((user) => user.role === "ADMIN" && !user.deletedAt);
  if (activeAdmins.length > 1) throw new Error("Only one active ADMIN is allowed");
}
