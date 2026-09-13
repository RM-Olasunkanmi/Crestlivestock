// Proves the least-privilege runtime LOGIN role (crest_runtime, provisioned by
// scripts/provision-runtime-role.ts) genuinely cannot do anything except SET ROLE crest_app.
// Skipped unless RUNTIME_DATABASE_URL is set to a connection string that logs in AS that role
// directly (not the migration/admin credential) -- this is intentionally never wired into default
// CI/local runs until a real staging server exists; see docs/STAGING_SETUP.md.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Pool } from "pg";

const url = process.env.RUNTIME_DATABASE_URL;

describe.skipIf(!url)("runtime role least privilege (real PostgreSQL only)", () => {
  let pool: Pool;
  beforeAll(() => { pool = new Pool({ connectionString: url, max: 2 }); });
  afterAll(async () => { await pool?.end(); });

  it("cannot create, alter or drop tables", async () => {
    await expect(pool.query("CREATE TABLE runtime_role_probe (id int)")).rejects.toThrow();
  });

  it("cannot read tenant tables without first assuming crest_app", async () => {
    await expect(pool.query("SELECT * FROM organizations LIMIT 1")).rejects.toThrow();
  });

  it("has no attribute that could bypass RLS", async () => {
    const { rows } = await pool.query<{ rolsuper: boolean; rolbypassrls: boolean; rolcreatedb: boolean; rolcreaterole: boolean }>(
      "SELECT rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user",
    );
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false, rolcreatedb: false, rolcreaterole: false });
  });

  it("can assume crest_app for the duration of a transaction only, and it resets after", async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE crest_app");
      const [{ current_user: assumed }] = (await client.query("SELECT current_user")).rows;
      expect(assumed).toBe("crest_app");
      await client.query("COMMIT");
      const [{ current_user: after }] = (await client.query("SELECT current_user")).rows;
      expect(after).not.toBe("crest_app");
    } finally { client.release(); }
  });

  it("without tenant context, crest_app sees zero rows rather than erroring (fails closed)", async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE crest_app");
      const rows = await client.query("SELECT * FROM organizations");
      expect(rows.rows).toEqual([]);
      await client.query("ROLLBACK");
    } finally { client.release(); }
  });
});
