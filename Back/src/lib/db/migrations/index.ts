import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Queryable, TransactionRunner } from "@/lib/db/queryable";
import type { Migration } from "@/lib/db/migrations/types";

export type { Migration } from "@/lib/db/migrations/types";

export const MIGRATION_ADVISORY_LOCK_KEY = 72_687_621;

type MigrationLedgerRow = {
  checksum: string;
};

type MigrationOutcome = "applied" | "skipped";

function migrationsDirCandidates(): string[] {
  const cwd = process.cwd();
  return [join(cwd, "src/lib/db/migrations"), join(cwd, "Back/src/lib/db/migrations")];
}

function resolveMigrationsDir(): string {
  for (const candidate of migrationsDirCandidates()) {
    if (existsSync(/* turbopackIgnore: true */ candidate) && statSync(/* turbopackIgnore: true */ candidate).isDirectory()) {
      return candidate;
    }
  }
  throw new Error(
    `Unable to locate SQL migrations directory. Looked in: ${migrationsDirCandidates().join(", ")}`,
  );
}

export function loadMigrations(): readonly Migration[] {
  const dir = resolveMigrationsDir();
  const files = readdirSync(/* turbopackIgnore: true */ dir)
    .filter((name) => name.toLowerCase().endsWith(".sql"))
    .sort();

  const byVersion = new Map<string, Migration>();
  for (const file of files) {
    const version = file.slice(0, -".sql".length);
    if (byVersion.has(version)) {
      throw new Error(`Duplicate migration version "${version}" discovered in ${dir}`);
    }
    byVersion.set(version, {
      version,
      sql: readFileSync(/* turbopackIgnore: true */ join(/* turbopackIgnore: true */ dir, file), "utf8"),
    });
  }

  return [...byVersion.values()];
}

export function normalizeSqlNewlines(sql: string): string {
  return sql.replace(/\r\n?/g, "\n");
}

export function migrationChecksum(sql: string): string {
  return createHash("sha256").update(normalizeSqlNewlines(sql), "utf8").digest("hex");
}

export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  const length = sql.length;
  let current = "";
  let hasContent = false;
  let index = 0;

  const flush = () => {
    const statement = current.trim();
    if (statement && hasContent) statements.push(statement);
    current = "";
    hasContent = false;
  };

  while (index < length) {
    const char = sql[index];
    const next = sql[index + 1];

    if (char === "-" && next === "-") {
      const newline = sql.indexOf("\n", index + 2);
      const stop = newline === -1 ? length : newline + 1;
      current += sql.slice(index, stop);
      index = stop;
      continue;
    }

    if (char === "/" && next === "*") {
      let depth = 1;
      let cursor = index + 2;
      while (cursor < length && depth > 0) {
        if (sql[cursor] === "/" && sql[cursor + 1] === "*") {
          depth += 1;
          cursor += 2;
        } else if (sql[cursor] === "*" && sql[cursor + 1] === "/") {
          depth -= 1;
          cursor += 2;
        } else {
          cursor += 1;
        }
      }
      current += sql.slice(index, cursor);
      index = cursor;
      continue;
    }

    if (char === "'") {
      hasContent = true;
      let cursor = index + 1;
      while (cursor < length) {
        if (sql[cursor] === "'") {
          if (sql[cursor + 1] === "'") {
            cursor += 2;
            continue;
          }
          cursor += 1;
          break;
        }
        cursor += 1;
      }
      current += sql.slice(index, cursor);
      index = cursor;
      continue;
    }

    if (char === '"') {
      hasContent = true;
      let cursor = index + 1;
      while (cursor < length) {
        if (sql[cursor] === '"') {
          if (sql[cursor + 1] === '"') {
            cursor += 2;
            continue;
          }
          cursor += 1;
          break;
        }
        cursor += 1;
      }
      current += sql.slice(index, cursor);
      index = cursor;
      continue;
    }

    if (char === "$") {
      const tagMatch = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(index));
      if (tagMatch) {
        hasContent = true;
        const tag = tagMatch[0];
        const bodyStart = index + tag.length;
        const close = sql.indexOf(tag, bodyStart);
        const stop = close === -1 ? length : close + tag.length;
        current += sql.slice(index, stop);
        index = stop;
        continue;
      }
    }

    if (char === ";") {
      flush();
      index += 1;
      continue;
    }

    if (!/\s/.test(char)) hasContent = true;
    current += char;
    index += 1;
  }

  flush();
  return statements;
}

async function ensureLedger(client: Queryable): Promise<void> {
  await client.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    )`,
  );
}

async function applyMigration(
  client: Queryable,
  migration: Migration,
  options: { advisoryLock: boolean },
): Promise<MigrationOutcome> {
  if (options.advisoryLock) {
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_ADVISORY_LOCK_KEY]);
  }
  await ensureLedger(client);

  const checksum = migrationChecksum(migration.sql);
  const existing = await client.query<MigrationLedgerRow>("SELECT checksum FROM schema_migrations WHERE version = $1", [migration.version]);
  if (existing.rows.length > 0) {
    if (existing.rows[0].checksum !== checksum) {
      throw new Error(`Migration checksum mismatch for ${migration.version}; refusing to continue`);
    }
    return "skipped";
  }

  for (const statement of splitSqlStatements(migration.sql)) {
    await client.query(statement);
  }

  await client.query("INSERT INTO schema_migrations (version, checksum, applied_at) VALUES ($1, $2, $3)", [
    migration.version,
    checksum,
    new Date().toISOString(),
  ]);
  return "applied";
}

export async function runMigrations(
  transaction: TransactionRunner,
  migrations: readonly Migration[] = loadMigrations(),
  options: { advisoryLock: boolean } = { advisoryLock: false },
): Promise<{ applied: string[]; skipped: string[] }> {
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const migration of migrations) {
    const outcome = await transaction((client) => applyMigration(client, migration, options));
    if (outcome === "applied") applied.push(migration.version);
    else skipped.push(migration.version);
  }

  return { applied, skipped };
}
