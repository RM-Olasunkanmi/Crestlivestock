import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Database } from "./database";

export async function migrate(db: Database) {
  await db.transaction(async tx => {
    await tx.query("SELECT pg_advisory_xact_lock(782341)");
    await tx.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())");
    const dir = resolve("db/migrations");
    for (const name of (await readdir(dir)).filter(n => n.endsWith(".sql")).sort()) {
      const sql = await readFile(resolve(dir, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const [existing] = await tx.query<{ checksum: string }>("SELECT checksum FROM schema_migrations WHERE name=$1", [name]);
      if (existing) {
        if (existing.checksum !== checksum) throw new Error(`Applied migration ${name} has changed. Add a new migration.`);
        continue;
      }
      // pg/PGlite extended query protocols accept one statement. Split using SQL-aware boundaries.
      for (const statement of splitSql(sql)) await tx.query(statement);
      await tx.query("INSERT INTO schema_migrations(name, checksum) VALUES ($1,$2)", [name, checksum]);
    }
  });
}
// Migration SQL uses $$ function bodies, line comments and single-quoted literals.
export function splitSql(sql: string): string[] {
  const statements: string[] = []; let start = 0; let quoted = false; let dollar = false; let comment = false;
  for (let i = 0; i < sql.length; i++) {
    if (comment) { if (sql[i] === "\n") comment = false; continue; }
    if (!quoted && !dollar && sql.slice(i, i + 2) === "--") { comment = true; i++; continue; }
    if (!quoted && sql.slice(i, i + 2) === "$$") { dollar = !dollar; i++; continue; }
    if (!dollar && sql[i] === "'") { if (quoted && sql[i+1] === "'") { i++; continue; } quoted = !quoted; }
    if (!quoted && !dollar && sql[i] === ";") { statements.push(sql.slice(start, i)); start = i + 1; }
  }
  if (sql.slice(start).trim()) statements.push(sql.slice(start));
  return statements.filter(s => s.trim());
}
