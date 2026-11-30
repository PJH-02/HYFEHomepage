import { createRequire } from "node:module";
import { Pool, type PoolClient, type QueryResultRow } from "@neondatabase/serverless";
import { loadMigrations, runMigrations } from "@/lib/db/migrations";
import type { Queryable, QueryResult, TransactionRunner } from "@/lib/db/queryable";

export type DatabaseAdapter = "local" | "neon";

type PgliteQuerySource = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
};

type PgliteInstance = PgliteQuerySource & {
  waitReady: Promise<void>;
  transaction: <T>(callback: (tx: PgliteQuerySource) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

type PgliteConstructor = new (dataDir?: string) => PgliteInstance;

let pgliteConstructor: PgliteConstructor | null = null;

function loadPglite(): PgliteConstructor {
  if (!pgliteConstructor) {
    const requireFromBack = createRequire(`${process.cwd()}/package.json`);
    const loaded = requireFromBack("@electric-sql/pglite") as { PGlite: PgliteConstructor };
    pgliteConstructor = loaded.PGlite;
  }
  return pgliteConstructor;
}

function explicitAdapter(): DatabaseAdapter | null {
  const value = process.env.HYFE_DB_ADAPTER?.trim().toLowerCase();
  if (!value) return null;
  if (value === "local") return "local";
  if (value === "neon" || value === "postgres") return "neon";
  throw new Error(`Unsupported HYFE_DB_ADAPTER "${value}". Use "local" or "neon".`);
}

function resolveAdapter(): DatabaseAdapter {
  const explicit = explicitAdapter();
  if (explicit === "local") return "local";
  if (explicit === "neon") {
    if (!process.env.DATABASE_URL?.trim()) throw new Error("DATABASE_URL is required when HYFE_DB_ADAPTER=neon");
    return "neon";
  }
  if (process.env.NODE_ENV === "test") return "local";
  if (process.env.DATABASE_URL?.trim()) return "neon";
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is required in production; refusing to fall back to a local demo database");
  }
  return "local";
}

export function isRemoteDatabase(): boolean {
  return resolveAdapter() === "neon";
}

export function shouldUsePostgres(): boolean {
  return isRemoteDatabase();
}

function wrapPglite(source: PgliteQuerySource): Queryable {
  return {
    async query<T extends QueryResultRow = QueryResultRow>(sql: string, values: readonly unknown[] = []): Promise<QueryResult<T>> {
      const result = await source.query(sql, [...values]);
      return { rows: result.rows as T[] };
    },
  };
}

function wrapPoolClient(client: PoolClient): Queryable {
  return {
    async query<T extends QueryResultRow = QueryResultRow>(sql: string, values: readonly unknown[] = []): Promise<QueryResult<T>> {
      const result = await client.query<T>(sql, [...values]);
      return { rows: result.rows as T[] };
    },
  };
}

type Backend = {
  adapter: DatabaseAdapter;
  queryable: Queryable;
  transaction: TransactionRunner;
  close: () => Promise<void>;
};

let backendPromise: Promise<Backend> | null = null;

function localDataDir(): string {
  return process.env.HYFE_PGLITE_PATH?.trim() || "./data/pglite";
}

async function createLocalBackend(): Promise<Backend> {
  const PGlite = loadPglite();
  const db = process.env.NODE_ENV === "test" ? new PGlite() : new PGlite(localDataDir());
  await db.waitReady;

  const queryable = wrapPglite(db);
  const transaction: TransactionRunner = (callback) =>
    db.transaction(async (tx) => callback(wrapPglite(tx as unknown as PgliteQuerySource)));

  await runMigrations(transaction, loadMigrations(), { advisoryLock: false });

  return { adapter: "local", queryable, transaction, close: () => db.close() };
}

function createNeonBackend(): Backend {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is required to use the Neon database adapter");
  const pool = new Pool({ connectionString: url });

  const queryable: Queryable = {
    async query<T extends QueryResultRow = QueryResultRow>(sql: string, values: readonly unknown[] = []): Promise<QueryResult<T>> {
      const result = await pool.query<T>(sql, [...values]);
      return { rows: result.rows as T[] };
    },
  };

  const transaction: TransactionRunner = async (callback) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const value = await callback(wrapPoolClient(client));
      await client.query("COMMIT");
      return value;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  };

  return { adapter: "neon", queryable, transaction, close: () => pool.end() };
}

function getBackend(): Promise<Backend> {
  if (!backendPromise) {
    backendPromise = (async () => (resolveAdapter() === "local" ? createLocalBackend() : createNeonBackend()))().catch((error) => {
      backendPromise = null;
      throw error;
    });
  }
  return backendPromise;
}

export async function query<T extends QueryResultRow = QueryResultRow>(sql: string, values: readonly unknown[] = []): Promise<T[]> {
  const backend = await getBackend();
  const result = await backend.queryable.query<T>(sql, values);
  return result.rows;
}

export async function transaction<T>(callback: (client: Queryable) => Promise<T>): Promise<T> {
  const backend = await getBackend();
  return backend.transaction(callback);
}

export async function closeDatabase(): Promise<void> {
  const pending = backendPromise;
  backendPromise = null;
  if (!pending) return;
  const backend = await pending;
  await backend.close();
}

export async function migrateDatabase(): Promise<{ applied: string[]; skipped: string[] }> {
  const backend = await getBackend();
  if (backend.adapter === "local") {
    return { applied: [], skipped: loadMigrations().map((migration) => migration.version) };
  }
  return runMigrations(backend.transaction, loadMigrations(), { advisoryLock: true });
}
