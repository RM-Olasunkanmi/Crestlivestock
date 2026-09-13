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
// Migration SQL uses $$ (or named $tag$) function/DO bodies, line comments and single-quoted
// literals. A named tag only closes on its own exact tag reappearing -- matching real Postgres
// dollar-quoting semantics -- so a DO $outer$ ... $outer$ block may itself contain nested,
// differently- (or identically-)tagged bodies such as a CREATE FUNCTION ... AS $$ ... $$ without
// the outer boundary being mistaken for closed.
export function splitSql(sql: string): string[] {
  const statements: string[] = []; let start = 0; let quoted = false; let dollarTag: string | null = null; let comment = false;
  for (let i = 0; i < sql.length; i++) {
    if (comment) { if (sql[i] === "\n") comment = false; continue; }
    if (!quoted && !dollarTag && sql.slice(i, i + 2) === "--") { comment = true; i++; continue; }
    if (!quoted) {
      if (dollarTag) {
        if (sql.slice(i, i + dollarTag.length) === dollarTag) { i += dollarTag.length - 1; dollarTag = null; continue; }
      } else {
        const tagMatch = /^\$([a-zA-Z_][a-zA-Z0-9_]*)?\$/.exec(sql.slice(i));
        if (tagMatch) { dollarTag = tagMatch[0]; i += dollarTag.length - 1; continue; }
      }
    }
    if (!dollarTag && sql[i] === "'") { if (quoted && sql[i+1] === "'") { i++; continue; } quoted = !quoted; }
    if (!quoted && !dollarTag && sql[i] === ";") { statements.push(sql.slice(start, i)); start = i + 1; }
  }
  if (sql.slice(start).trim()) statements.push(sql.slice(start));
  return statements.filter(s => s.trim());
}
