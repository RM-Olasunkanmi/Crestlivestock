// Idempotently provisions the least-privilege runtime LOGIN role against a staging/production
// PostgreSQL server, using the administrative MIGRATION_DATABASE_URL. Never grants BYPASSRLS,
// SUPERUSER, CREATEDB or CREATEROLE. Run this once per environment after `npm run db:migrate`
// (migration 001 creates the NOLOGIN `crest_app` role that this script grants membership in).
//
// Required env: MIGRATION_DATABASE_URL (admin), RUNTIME_ROLE_PASSWORD (the password to set/rotate
// for the runtime role). Optional: RUNTIME_ROLE_NAME (default crest_runtime).
import { Pool, Client } from "pg";

async function main() {
  const adminUrl = process.env.MIGRATION_DATABASE_URL;
  if (!adminUrl) throw new Error("Missing MIGRATION_DATABASE_URL. See docs/STAGING_SETUP.md.");
  const password = process.env.RUNTIME_ROLE_PASSWORD;
  if (!password || password.length < 16) throw new Error("Set RUNTIME_ROLE_PASSWORD to a real per-environment secret of at least 16 characters. Never commit it.");
  const roleName = process.env.RUNTIME_ROLE_NAME || "crest_runtime";
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(roleName)) throw new Error("RUNTIME_ROLE_NAME must be a lowercase SQL identifier.");

  const pool = new Pool({ connectionString: adminUrl, max: 1 });
  try {
    const dbNameRow = await pool.query<{ current_database: string }>("SELECT current_database()");
    const dbName = dbNameRow.rows[0].current_database;

    // CREATE/ALTER ROLE's PASSWORD clause requires a literal, not a bind parameter ($1 is rejected
    // with a syntax error), so the password is escaped client-side with pg's own literal-escaping
    // (handles quotes/backslashes safely) rather than string-concatenated raw.
    const escapedPassword = new Client().escapeLiteral(password);
    const existing = await pool.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [roleName]);
    if (existing.rowCount === 0) {
      await pool.query(`CREATE ROLE ${quoteIdent(roleName)} LOGIN PASSWORD ${escapedPassword} NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT`);
      console.log(`Created role ${roleName}.`);
    } else {
      await pool.query(`ALTER ROLE ${quoteIdent(roleName)} LOGIN PASSWORD ${escapedPassword} NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT`);
      console.log(`Role ${roleName} already existed; password/attributes reset.`);
    }

    await pool.query(`GRANT CONNECT ON DATABASE ${quoteIdent(dbName)} TO ${quoteIdent(roleName)}`);

    const appRole = await pool.query("SELECT 1 FROM pg_roles WHERE rolname = 'crest_app'");
    if (appRole.rowCount === 0) throw new Error("crest_app role does not exist yet. Run `npm run db:migrate` first.");
    await pool.query(`GRANT crest_app TO ${quoteIdent(roleName)}`);

    const verify = await pool.query<{ rolsuper: boolean; rolbypassrls: boolean; rolcreatedb: boolean; rolcreaterole: boolean; rolinherit: boolean }>(
      "SELECT rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolinherit FROM pg_roles WHERE rolname = $1",
      [roleName],
    );
    const attrs = verify.rows[0];
    if (attrs.rolsuper || attrs.rolbypassrls || attrs.rolcreatedb || attrs.rolcreaterole) {
      throw new Error(`Provisioning invariant violated: ${roleName} must not be superuser/bypassrls/createdb/createrole. Got ${JSON.stringify(attrs)}.`);
    }
    // NOINHERIT means the role must explicitly SET ROLE crest_app for tenant-table access,
    // matching the application's SET LOCAL ROLE crest_app pattern in every service transaction.
    console.log(`${roleName} provisioned: NOSUPERUSER, NOBYPASSRLS, NOCREATEDB, NOCREATEROLE, NOINHERIT, member of crest_app.`);
    console.log("Set DATABASE_URL for the application runtime to use this role's credentials. Never use MIGRATION_DATABASE_URL at runtime.");
  } finally {
    await pool.end();
  }
}

function quoteIdent(identifier: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(identifier)) throw new Error(`Refusing to use unsafe identifier: ${identifier}`);
  return `"${identifier}"`;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
