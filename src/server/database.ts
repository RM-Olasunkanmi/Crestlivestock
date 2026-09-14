import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { logEvent } from "./observability";

export interface Sql {
  query<T extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Database extends Sql {
  transaction<T>(work: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export function embeddedDatabase(path?: string): Database {
  if (path) mkdirSync(path, { recursive: true });
  const db = new PGlite(path);
  const wrap = (client: Pick<PGlite, "query">): Sql => ({
    query: async <T extends Record<string, unknown>>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows,
  });
  return { ...wrap(db), transaction: (work) => db.transaction(tx => work(wrap(tx))), close: () => db.close() };
}
export function postgresDatabase(url: string): Database {
  const pool = new Pool({ connectionString: url, max: 8 });
  // Providers can reset idle pooled sockets. pg removes that client automatically, but without an
  // error listener Node treats the event as uncaught and may dump connection metadata.
  pool.on("error", error => logEvent("database_pool_error", {
    errorType: error.constructor.name,
    code: typeof (error as NodeJS.ErrnoException).code === "string" ? (error as NodeJS.ErrnoException).code : "unknown",
  }));
  return {
    query: async <T extends Record<string, unknown>>(sql: string, params?: unknown[]) => (await pool.query<T>(sql, params)).rows,
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work({ query: async <T extends Record<string, unknown>>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows });
        await client.query("COMMIT");
        return result;
      } catch (error) { await client.query("ROLLBACK"); throw error; }
      finally { client.release(); }
    },
    close: () => pool.end(),
  };
}
export function configuredDatabase(migration = false): Database {
  if (process.env.DATABASE_DRIVER === "pglite") {
    if (process.env.NODE_ENV === "production" && process.env.CREST_LOCAL_PRODUCTION_TEST !== "true") throw new Error("Production requires PostgreSQL. PGlite is only allowed for explicit loopback production-build tests (CREST_LOCAL_PRODUCTION_TEST=true).");
    if (process.env.CREST_DEMO_MODE !== "true" || !process.env.PGLITE_DATA_DIR) throw new Error("PGlite requires CREST_DEMO_MODE=true and PGLITE_DATA_DIR.");
    return embeddedDatabase(resolve(process.env.PGLITE_DATA_DIR));
  }
  if (process.env.DATABASE_DRIVER === "postgres") {
    const url = migration ? process.env.MIGRATION_DATABASE_URL : process.env.DATABASE_URL;
    if (!url) throw new Error(`Missing ${migration ? "MIGRATION_DATABASE_URL" : "DATABASE_URL"}. See docs/DEVELOPMENT.md.`);
    return postgresDatabase(url);
  }
  throw new Error("Set DATABASE_DRIVER=pglite or postgres. See .env.example.");
}
const globalDb = globalThis as typeof globalThis & { crestDatabase?: Database };
export function database(): Database { return globalDb.crestDatabase ??= configuredDatabase(); }
