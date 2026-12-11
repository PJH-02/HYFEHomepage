import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import {
  loadMigrations,
  migrationChecksum,
  runMigrations,
  splitSqlStatements,
  type Migration,
} from "@/lib/db/migrations";
import type { Queryable, TransactionRunner } from "@/lib/db/queryable";
import { createSeedDatabase } from "@/lib/db/seed-data";
import { cloneEmptyDatabase, loadDemoDatabase, saveDemoDatabase } from "@/lib/db/local-store";
import { createPost, getAttachmentForDownload, getPost, listPosts, recordInterviewViewed } from "@/lib/db/post-repository";
import { approveUser, rejectUser } from "@/lib/db/user-repository";
import { downloadRecruitmentAsset } from "@/lib/recruiting/download-asset";
import { writeObject } from "@/lib/storage/object-storage";

type QuerySource = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
};

function wrap(source: QuerySource): Queryable {
  return {
    async query(sql: string, values: readonly unknown[] = []) {
      const result = await source.query(sql, [...values]);
      return { rows: result.rows };
    },
  } as unknown as Queryable;
}

function createHarness(db: PGlite): { client: Queryable; transaction: TransactionRunner } {
  const client = wrap(db as unknown as QuerySource);
  const transaction: TransactionRunner = (callback) => db.transaction(async (tx) => callback(wrap(tx as unknown as QuerySource)));
  return { client, transaction };
}

async function openDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.waitReady;
  return db;
}

describe("ordered SQL migrations", () => {
  it("discovers .sql migrations from disk in filename order", () => {
    const migrations = loadMigrations();
    const versions = migrations.map((migration) => migration.version);
    expect(versions).toContain("0001_baseline");
    expect([...versions].sort()).toEqual(versions);
    const baseline = migrations.find((migration) => migration.version === "0001_baseline");
    expect(baseline?.sql).toMatch(/CREATE TABLE IF NOT EXISTS users/);
  });

  it("applies the baseline once and is safe to rerun", async () => {
    const db = await openDatabase();
    try {
      const { client, transaction } = createHarness(db);
      const first = await runMigrations(transaction, loadMigrations(), { advisoryLock: false });
      const versions = loadMigrations().map((migration) => migration.version);
      expect(first.applied).toEqual(versions);

      const second = await runMigrations(transaction, loadMigrations(), { advisoryLock: false });
      expect(second.applied).toEqual([]);
      expect(second.skipped).toEqual(versions);

      const ledger = await client.query<{ version: string }>("SELECT version FROM schema_migrations ORDER BY version");
      expect(ledger.rows.map((row) => row.version)).toEqual(versions);
    } finally {
      await db.close();
    }
  });

  it("backfills only explicit Korean entry-year suffixes and leaves ambiguous department values intact", async () => {
    const db = await openDatabase();
    try {
      const { transaction } = createHarness(db);
      await runMigrations(transaction, loadMigrations(), { advisoryLock: false });
      await db.query("INSERT INTO member_profiles(id,name,department,created_at,updated_at) VALUES ('legacy-2024','Legacy A','경영학부 2024학번','now','now'),('legacy-24','Legacy B','응용 수학 학부 24학번','now','now'),('legacy-ambiguous','Legacy C','공학부 2055학번','now','now')");
      const migration = loadMigrations().find((item) => item.version === "0005_member_student_year");
      expect(migration).toBeDefined();
      await db.exec(migration!.sql);
      const rows = await db.query("SELECT id,department,student_year FROM member_profiles WHERE id LIKE 'legacy-%' ORDER BY id");
      expect(rows.rows).toEqual([
        { id: "legacy-2024", department: "경영학부", student_year: 2024 },
        { id: "legacy-24", department: "응용 수학 학부", student_year: 2024 },
        { id: "legacy-ambiguous", department: "공학부 2055학번", student_year: null },
      ]);
    } finally {
      await db.close();
    }
  });

  it("adds only the requested 2026 award facts and leaves unrelated history intact on rerun", async () => {
    const db = await openDatabase();
    try {
      const { transaction } = createHarness(db);
      // 0008 replaces the whole timeline, so it is left out here to test 0006 on its own.
      await runMigrations(transaction, loadMigrations().filter((item) => item.version !== "0006_2026_award_history" && item.version !== "0008_history_match_mockup_v135"), { advisoryLock: false });
      await db.query("INSERT INTO history_events(id,year,content,created_at,updated_at) VALUES('unrelated-2026',2026,'Existing user history','now','now'),('legacy-2007',2007,'한양금융공학회 설립 — 파생상품에 대한 관심을 학내의 깊이 있는 학습으로','now','now'),('unrelated-2007',2007,'Existing 2007 history entry','now','now')");
      const migration = loadMigrations().find((item) => item.version === "0006_2026_award_history");
      expect(migration).toBeDefined();
      await db.exec(migration!.sql);
      await db.exec(migration!.sql);
      const rows = await db.query("SELECT id,content FROM history_events WHERE year=2026 ORDER BY id");
      expect(rows.rows).toEqual([
        { id: "history-2026-hasfca-h1", content: "HASFCA 연합세션(리서치팀) 초대 우승" },
        { id: "history-2026-hasfca-h2", content: "HASFCA 연합세션(리서치팀) 2회 우승" },
        { id: "history-2026-hiffy-h2", content: "HIFFY 연합세션 초대 우승" },
        { id: "unrelated-2026", content: "Existing user history" },
      ]);
      const history2007 = await db.query("SELECT id,content FROM history_events WHERE year=2007 ORDER BY id");
      expect(history2007.rows).toEqual([
        { id: "legacy-2007", content: "한양금융공학회 설립 — 파생상품에 대한 관심을 학내의 깊이 있는 학습으로 이어 가기 위해 세워졌습니다." },
        { id: "unrelated-2007", content: "Existing 2007 history entry" },
      ]);
    } finally {
      await db.close();
    }
  });

  it("merges a self-created profile into the admin-made profile of the same person", async () => {
    const db = await openDatabase();
    try {
      const { transaction } = createHarness(db);
      const version = "0011_merge_duplicate_profiles";
      await runMigrations(transaction, loadMigrations().filter((item) => item.version !== version), { advisoryLock: false });
      const user = (id: string, name: string, cohort: number) => db.query("INSERT INTO users(id,login_id,password_hash,name,role,cohort,created_at,updated_at) VALUES($1,$1,'x',$2,'MEMBER',$3,'now','now')", [id, name, cohort]);
      const profile = (id: string, userId: string | null, name: string, cohort: number, careers: string, photo: string | null) => db.query("INSERT INTO member_profiles(id,user_id,name,cohort,team,careers,photo_key,is_executive,created_at,updated_at) VALUES($1,$2,$3,$4,'IBD',$5::jsonb,$6,$7,'now','now')", [id, userId, name, cohort, careers, photo, userId === null]);
      await user("u-ayeon", "정아연", 38);
      await profile("admin-ayeon", null, "정아연", 38, '[{"org":"대신증권","type":"intern"}]', "admin-photo");
      await profile("self-ayeon", "u-ayeon", "정 아연", 38, "[]", "self-photo");
      await user("u-twin", "김동명", 37);
      await profile("admin-twin-1", null, "김동명", 37, "[]", null);
      await profile("admin-twin-2", null, "김동명", 37, "[]", null);
      await profile("self-twin", "u-twin", "김동명", 37, "[]", null);
      const migration = loadMigrations().find((item) => item.version === version);
      expect(migration).toBeDefined();
      await db.exec("BEGIN;" + migration!.sql + "COMMIT;");
      const rows = await db.query<{ id: string; user_id: string | null; deleted: boolean; photo_key: string | null; careers: unknown }>("SELECT id,user_id,deleted_at IS NOT NULL AS deleted,photo_key,careers FROM member_profiles ORDER BY id");
      const byId = Object.fromEntries(rows.rows.map((row) => [row.id, row]));
      expect(byId["admin-ayeon"]).toMatchObject({ user_id: "u-ayeon", deleted: false, photo_key: "admin-photo", careers: [{ org: "대신증권", type: "intern" }] });
      expect(byId["self-ayeon"]).toMatchObject({ user_id: null, deleted: true });
      // 동명이인 후보가 둘이면 건드리지 않는다
      expect(byId["self-twin"]).toMatchObject({ user_id: "u-twin", deleted: false });
      expect(byId["admin-twin-1"].user_id).toBeNull();
    } finally {
      await db.close();
    }
  });

  it("fixes the HAFSCA spelling in history entries", async () => {
    const db = await openDatabase();
    try {
      const { transaction } = createHarness(db);
      await runMigrations(transaction, loadMigrations(), { advisoryLock: false });
      const rows = await db.query<{ content: string }>("SELECT content FROM history_events WHERE content LIKE '%HA%SCA%' ORDER BY sort_order");
      expect(rows.rows.map((row) => row.content)).toEqual([
        "HAFSCA 연합세션 (리서치팀) · 상반기",
        "HAFSCA 연합세션 (리서치팀) · 하반기",
      ]);
    } finally {
      await db.close();
    }
  });

  it("replaces the history timeline with the mockup v135 list", async () => {
    const db = await openDatabase();
    try {
      const { transaction } = createHarness(db);
      await runMigrations(transaction, loadMigrations().filter((item) => item.version !== "0008_history_match_mockup_v135"), { advisoryLock: false });
      await db.query("INSERT INTO history_events(id,year,content,created_at,updated_at) VALUES('legacy-2019',2019,'Old timeline entry','now','now')");
      const migration = loadMigrations().find((item) => item.version === "0008_history_match_mockup_v135");
      expect(migration).toBeDefined();
      await db.exec(migration!.sql);
      const rows = await db.query("SELECT year,content,term_label,is_highlight FROM history_events ORDER BY sort_order");
      expect(rows.rows).toEqual([
        { year: 2026, content: "39기 모집 · 파생상품 · 퀀트 · IBD · 리서치 4개 팀", term_label: null, is_highlight: false },
        { year: 2026, content: "HASFCA 연합세션 (리서치팀) · 상반기", term_label: "초대 우승", is_highlight: true },
        { year: 2026, content: "HASFCA 연합세션 (리서치팀) · 하반기", term_label: "2회 우승", is_highlight: true },
        { year: 2026, content: "HIFFY 연합세션 · 하반기", term_label: "초대 우승", is_highlight: true },
        { year: 2025, content: "WorldQuant International Quant Championship", term_label: "한국 본선 2팀 진출", is_highlight: true },
        { year: 2025, content: "CFA Research Challenge", term_label: "한국 본선 입상", is_highlight: true },
        { year: 2024, content: "CFA Research Challenge", term_label: "한국 본선 입상 · 결선 진출", is_highlight: true },
        { year: 2023, content: "WorldQuant International Quant Championship", term_label: "한국 본선 입상", is_highlight: true },
        { year: 2023, content: "CFA Research Challenge", term_label: "한국 본선 입상", is_highlight: true },
        { year: 2022, content: "DB GAPS 투자대회 · DB 금융경제공모전", term_label: "본선 입상", is_highlight: true },
        { year: 2022, content: "CFA Research Challenge", term_label: "한국 본선 입상", is_highlight: true },
        { year: 2021, content: "CFA Research Challenge", term_label: "한국 본선 입상", is_highlight: true },
        { year: 2021, content: "한국거래소 파생상품 경진대회", term_label: "본선 입상", is_highlight: true },
        { year: 2007, content: "한양대학교 금융공학회 결성", term_label: null, is_highlight: false },
      ]);
    } finally {
      await db.close();
    }
  });

  it("rolls back a failing migration without recording it", async () => {
    const db = await openDatabase();
    try {
      const { client, transaction } = createHarness(db);
      const good: Migration = { version: "test_good", sql: "CREATE TABLE migration_good (id INTEGER PRIMARY KEY);" };
      const bad: Migration = {
        version: "test_bad",
        sql: "CREATE TABLE migration_bad (id INTEGER PRIMARY KEY); INSERT INTO missing_table (id) VALUES (1);",
      };

      await runMigrations(transaction, [good], { advisoryLock: false });
      await expect(runMigrations(transaction, [bad], { advisoryLock: false })).rejects.toThrow();

      const ledger = await client.query<{ version: string }>("SELECT version FROM schema_migrations ORDER BY version");
      expect(ledger.rows.map((row) => row.version)).toEqual(["test_good"]);

      const tables = await client.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name IN ('migration_good', 'migration_bad')
         ORDER BY table_name`,
      );
      expect(tables.rows.map((row) => row.table_name)).toEqual(["migration_good"]);
    } finally {
      await db.close();
    }
  });

  it("rejects a changed checksum for an already-applied migration", async () => {
    const db = await openDatabase();
    try {
      const { transaction } = createHarness(db);
      await runMigrations(transaction, [{ version: "checksum_case", sql: "CREATE TABLE checksum_one (id INTEGER);" }], {
        advisoryLock: false,
      });

      await expect(
        runMigrations(transaction, [{ version: "checksum_case", sql: "CREATE TABLE checksum_two (id INTEGER);" }], {
          advisoryLock: false,
        }),
      ).rejects.toThrow(/checksum mismatch/i);
    } finally {
      await db.close();
    }
  });

  it("normalizes CRLF and LF before computing checksums", async () => {
    const lf = "CREATE TABLE newline_case (id INTEGER);\nCREATE INDEX newline_case_idx ON newline_case(id);\n";
    const crlf = lf.replace(/\n/g, "\r\n");
    expect(migrationChecksum(crlf)).toBe(migrationChecksum(lf));

    const db = await openDatabase();
    try {
      const { transaction } = createHarness(db);
      const applied = await runMigrations(transaction, [{ version: "newline_case", sql: lf }], { advisoryLock: false });
      expect(applied.applied).toEqual(["newline_case"]);

      const rerun = await runMigrations(transaction, [{ version: "newline_case", sql: crlf }], { advisoryLock: false });
      expect(rerun.skipped).toEqual(["newline_case"]);
    } finally {
      await db.close();
    }
  });

  it("splits literal semicolons, comments and dollar-quoted bodies safely", async () => {
    const sql = [
      "-- leading; comment that must not split",
      'CREATE TABLE "odd;name" (id INTEGER PRIMARY KEY, note TEXT);',
      "/* block ; comment */ INSERT INTO \"odd;name\" (id, note) VALUES (1, 'a;b');",
      "INSERT INTO \"odd;name\" (id, note) VALUES (2, 'it''s; escaped');",
      "DO $body$",
      "BEGIN",
      "  INSERT INTO \"odd;name\" (id, note) VALUES (3, 'x;y');",
      "  RAISE NOTICE 'inside; body';",
      "END",
      "$body$;",
    ].join("\n");

    const statements = splitSqlStatements(sql);
    expect(statements).toHaveLength(4);
    expect(statements[1]).toContain("'a;b'");
    expect(statements[3].startsWith("DO $body$")).toBe(true);

    const db = await openDatabase();
    try {
      const { client } = createHarness(db);
      for (const statement of statements) await client.query(statement);
      const rows = await client.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM "odd;name"');
      expect(rows.rows[0].count).toBe(3);
    } finally {
      await db.close();
    }
  });
});

describe("row-level repository persistence", () => {
  it("keeps concurrent independent writes instead of overwriting a snapshot", async () => {
    await saveDemoDatabase(createSeedDatabase());
    const created = await Promise.all([
      createPost({ actor: { id: "user-admin", role: "ADMIN" }, boardType: "PUBLIC_REPORT", payload: { title: "동시 쓰기 A", content: "A" } }),
      createPost({ actor: { id: "user-admin", role: "ADMIN" }, boardType: "PUBLIC_REPORT", payload: { title: "동시 쓰기 B", content: "B" } }),
      createPost({ actor: { id: "user-admin", role: "ADMIN" }, boardType: "PUBLIC_REPORT", payload: { title: "동시 쓰기 C", content: "C" } }),
    ]);

    const posts = await listPosts("PUBLIC_REPORT");
    const ids = new Set(posts.map((post) => post.id));
    for (const post of created) expect(ids.has(post.id)).toBe(true);
  });

  it("increments interview views atomically", async () => {
    await saveDemoDatabase(createSeedDatabase());
    const before = await getPost("post-interview-1");
    expect(before).not.toBeNull();

    await Promise.all(Array.from({ length: 5 }, () => recordInterviewViewed({ actorId: "user-interview", postId: "post-interview-1" })));

    const after = await getPost("post-interview-1");
    expect(after!.viewCount).toBe(before!.viewCount + 5);
    const database = await loadDemoDatabase();
    expect(database.auditLogs.filter((log) => log.action === "INTERVIEW_VIEWED" && log.resourceId === "post-interview-1")).toHaveLength(5);
  });

  it("increments attachment and recruitment downloads atomically", async () => {
    await saveDemoDatabase(createSeedDatabase());
    const beforePost = await getPost("post-team-ib-1");
    expect(beforePost).not.toBeNull();

    await Promise.all(
      Array.from({ length: 5 }, () =>
        getAttachmentForDownload({ actorRole: "MEMBER", actorId: "user-member", attachmentId: "att-team-1" }),
      ),
    );
    const afterPost = await getPost("post-team-ib-1");
    expect(afterPost!.downloadCount).toBe(beforePost!.downloadCount + 5);

    await writeObject("public", "recruiting/application-form.pdf", "local test asset");
    const beforeAsset = (await loadDemoDatabase()).recruitmentAssets.find((asset) => asset.id === "recruit-application-1");
    expect(beforeAsset).toBeDefined();
    await Promise.all(Array.from({ length: 4 }, () => downloadRecruitmentAsset("APPLICATION_FORM")));
    const afterAsset = (await loadDemoDatabase()).recruitmentAssets.find((asset) => asset.id === "recruit-application-1");
    expect(afterAsset!.downloadCount).toBe(beforeAsset!.downloadCount + 4);
  });

  it("clears rejection fields when a rejected user is approved", async () => {
    await saveDemoDatabase(createSeedDatabase());
    const rejected = await rejectUser({ actorId: "user-admin", userId: "user-member", reason: "테스트 반려" });
    expect(rejected).toMatchObject({ role: "PENDING_USER", rejectionReason: "테스트 반려" });
    expect(rejected.rejectedAt).not.toBeNull();

    const approved = await approveUser({ actorId: "user-admin", userId: "user-member" });
    expect(approved).toMatchObject({ role: "MEMBER", rejectedAt: null, rejectedBy: null, rejectionReason: null });
    expect(approved.approvedAt).not.toBeNull();

    await expect(approveUser({ actorId: "user-admin", userId: "user-admin" })).rejects.toThrow(/admin/);
  });

  it("does not auto-seed demo accounts when an empty database is loaded", async () => {
    await saveDemoDatabase(createSeedDatabase());
    await saveDemoDatabase(cloneEmptyDatabase());
    const database = await loadDemoDatabase();
    expect(database.users).toHaveLength(0);
  });

  it("refuses snapshot saves when a remote adapter is selected", async () => {
    const previousAdapter = process.env.HYFE_DB_ADAPTER;
    const previousUrl = process.env.DATABASE_URL;
    process.env.HYFE_DB_ADAPTER = "neon";
    process.env.DATABASE_URL = "postgres://invalid.local/hyfe";
    try {
      await expect(saveDemoDatabase(createSeedDatabase())).rejects.toThrow(/remote database/i);
    } finally {
      if (previousAdapter === undefined) delete process.env.HYFE_DB_ADAPTER;
      else process.env.HYFE_DB_ADAPTER = previousAdapter;
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
  });
});
