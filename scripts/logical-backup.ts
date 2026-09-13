// Substitute for pg_dump/pg_restore, which are not installed in this environment (no binary
// anywhere on disk -- see docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md, Backup). Uses the existing
// `pg` dependency directly: introspects the public schema via information_schema/pg_catalog,
// then COPYs every table out as plain SQL INSERT statements in FK-safe dependency order.
//
// This is NOT a drop-in pg_dump replacement: no custom-format output, no parallel dump, no
// large-object handling, and restore is plain `psql`-style SQL execution, not pg_restore. It is
// good enough to prove "the data can be exported and re-loaded elsewhere," not to replace a real
// pg_dump/pg_restore pipeline. Get real pg_dump/pg_restore onto a machine with dashboard/CLI access
// before treating this as the production backup mechanism.
//
// Usage: npx tsx --env-file=.env.staging.local scripts/logical-backup.ts <output-file.sql>
import { writeFileSync } from "node:fs";
import { Client } from "pg";

function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (value instanceof Date) return `'${value.toISOString()}'`;
  if (Buffer.isBuffer(value)) return `'\\x${value.toString("hex")}'`;
  if (typeof value === "object") return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function main() {
  const outFile = process.argv[2];
  if (!outFile) throw new Error("Usage: logical-backup.ts <output-file.sql>");
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("Set MIGRATION_DATABASE_URL (e.g. via --env-file=.env.staging.local).");

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    // Dependency order via foreign keys so restore (plain sequential INSERT) never violates one.
    // A simple topological sort; tables with no FK among each other keep declaration order.
    const { rows: fkPairs } = await client.query<{ child: string; parent: string }>(`
      SELECT DISTINCT
        tc.table_name AS child, ccu.table_name AS parent
      FROM information_schema.table_constraints tc
      JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public' AND tc.table_name <> ccu.table_name
    `);
    const { rows: tableRows } = await client.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`,
    );
    const allTables = tableRows.map(r => r.table_name);
    const deps = new Map<string, Set<string>>(allTables.map(t => [t, new Set<string>()]));
    for (const { child, parent } of fkPairs) deps.get(child)?.add(parent);

    const ordered: string[] = [];
    const visiting = new Set<string>();
    function visit(table: string) {
      if (ordered.includes(table) || visiting.has(table)) return;
      visiting.add(table);
      for (const dep of deps.get(table) ?? []) if (dep !== table) visit(dep);
      visiting.delete(table);
      ordered.push(table);
    }
    for (const table of allTables) visit(table);

    const lines: string[] = [
      `-- Logical backup (Node/pg substitute for pg_dump) of ${new URL(url).hostname}, generated ${new Date().toISOString()}`,
      `-- NOT a pg_dump custom-format file. Restore by executing this file's statements against an empty, migrated database.`,
      `BEGIN;`,
    ];
    let totalRows = 0;
    for (const table of ordered) {
      const { rows: cols } = await client.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`,
        [table],
      );
      const columnNames = cols.map(c => c.column_name);
      const { rows: data } = await client.query(`SELECT * FROM "${table}"`);
      totalRows += data.length;
      lines.push(`-- ${table}: ${data.length} row(s)`);
      for (const row of data) {
        const values = columnNames.map(c => sqlLiteral((row as Record<string, unknown>)[c]));
        lines.push(`INSERT INTO "${table}"(${columnNames.map(c => `"${c}"`).join(",")}) VALUES (${values.join(",")});`);
      }
    }
    lines.push(`COMMIT;`);
    writeFileSync(outFile, lines.join("\n"), "utf8");
    console.log(`Wrote ${outFile}: ${ordered.length} tables, ${totalRows} rows.`);
  } finally {
    await client.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
