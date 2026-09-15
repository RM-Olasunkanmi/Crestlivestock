# Database: Production/Staging Operations

This describes the database role model, backup/restore expectations and performance posture for a
real hosted PostgreSQL/Supabase deployment. It is written from the schema and code as of migration
009; see `docs/POSTGRESQL_STAGING_HANDOFF.md` for what has actually been executed against a hosted
server versus what is design-only pending credentials (as of this writing: design-only).

## Role model

Three distinct roles exist, never two conflated into one:

| Role | Login | Attributes | Used by | Never used by |
| --- | --- | --- | --- | --- |
| Migration/admin (e.g. Supabase's `postgres`) | Yes | Superuser or equivalent DDL rights, `BYPASSRLS` | `npm run db:migrate`, `npm run db:seed`/`db:seed:admin`, `npm run db:provision-runtime`, manual DBA SQL | The application server; never set as `DATABASE_URL` |
| `crest_app` | **No** (`NOLOGIN`) | `NOSUPERUSER`, `NOBYPASSRLS`; owns no tables; narrow per-table `SELECT`/`INSERT`/scoped `UPDATE` grants only (see migrations 001, 003-009) | Assumed via `SET LOCAL ROLE crest_app` inside every service transaction (`OperationScope.scoped`, `LivestockService`, `TaskService`, `auth.ts`) | Never logged into directly -- it has no password and `NOLOGIN` |
| `crest_runtime` (or your chosen name) | Yes | `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOBYPASSRLS`, `NOINHERIT`; member of `crest_app` only | The application server (`DATABASE_URL`) | Migrations; it cannot create tables or alter schema |

`crest_runtime` is provisioned by `scripts/provision-runtime-role.ts` (`npm run db:provision-runtime`),
not by hand, so the invariant (no superuser/bypassrls/createdb/createrole) is asserted by code every
time it runs, not just documented. `NOINHERIT` is deliberate: `crest_runtime` has zero privileges of
its own outside an explicit `SET LOCAL ROLE crest_app` inside a transaction, matching exactly what
the application code already does. See `tests/runtime-role.test.ts` for the adversarial proof
(skipped until `RUNTIME_DATABASE_URL` points at a real provisioned role).

Migration 001 creates `crest_app` with `GRANT crest_app TO CURRENT_USER` (whoever runs the
migration). This means the *migration* role can also assume `crest_app`, which is intentional and
harmless (it's how `npm run db:seed` and the SECURITY DEFINER functions work) -- the security
boundary is that `crest_runtime` (or any other login the application actually uses) can **only**
reach tenant data through `crest_app`'s narrow grants, never through its own privileges.

## RLS model

Every tenant table has `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` (so even a table
owner/superuser query without a policy match sees nothing, unless it also has `BYPASSRLS` --
`crest_app` and `crest_runtime` never do). Policies compare `organization_id` (or `id` for the
`organizations` table itself) to `current_setting('crest.organization_id', true)`, which is set with
`set_config(..., true)` (transaction-local, `is_local = true`) inside every `OperationScope.scoped`
call. Both the role switch (`SET LOCAL ROLE`) and the tenant context (`set_config(..., true)`) are
guaranteed by PostgreSQL to reset at transaction end regardless of connection pooling -- this is the
mechanism, not just a convention, that prevents tenant-context leakage between pooled connections.
`tests/database.test.ts`'s "pooled connections never leak tenant context between interleaved
concurrent requests" test exercises this directly with real concurrency.

## Backup / restore

Not yet rehearsed (no hosted project existed when this was written). Once a staging project exists:

- **Supabase-managed projects**: enable Point-in-Time Recovery (PITR) if the plan supports it, or
  rely on Supabase's automatic daily backups on lower tiers. Document the retention window shown in
  the project's Database -> Backups settings here once known.
- **Self-managed PostgreSQL**: use `pg_dump --format=custom` on a schedule, store off-host, and
  verify restores periodically with `pg_restore` into a scratch database.
- **Restore rehearsal procedure** (do this on a disposable project/database only): take a backup,
  restore it into a fresh database, run `npm run db:migrate` against it (expect zero new migrations
  applied, all checksums verified), run `npm test` with `TEST_DATABASE_URL` pointed at the restored
  database, and confirm application-level reads succeed via `npm run db:seed:admin` + `npm start`
  + sign-in. Record the actual restore duration and any manual steps needed.
- Never rehearse against a database that holds real farm data, and never claim a restore was
  verified unless it was actually performed and its output inspected.

## Performance posture

Indexes already present (see `docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md` "Performance" section for
the full list: `cycles_operations`, `economics_summary`/`economics_cycle`, `telemetry_latest`/
`telemetry_history`, `devices_location`, `placement_latest`, `geography_farm`, plus the foundation
indexes `zones_owner`, `pens_owner`, `events_history`, `counts_history`). Query limits are enforced
in the service layer, not left to the client: cycles 100, economics 50, sensor devices 200, device
reading history 100, geo features 100/map, sensor ingestion batches capped at 200, channels capped
at 32/device, geo features capped at 500 vertices/100KB.

Before trusting any of this at real scale: run `EXPLAIN ANALYZE` on the dashboard summary query
(`DashboardService.summary`), the latest-sensor-reading query (`LATERAL` per-channel lookup), and
the cycle-metrics query, against a hosted database seeded with a realistic volume (see Phase 17 in
the original brief: multiple devices/channels, thousands-to-tens-of-thousands of readings, clearly
labeled test data). This has not been done yet -- do it against staging, never production, and
record actual query plans and timings here rather than assuming the PGlite-scale numbers generalize.

## Health endpoint

`GET /api/health` is a cheap liveness probe only -- no database connection, no query, just proof the
process is running. It is what Render's deploy health check hits (`render.yaml`'s
`healthCheckPath`), so it must never block on the database.

`GET /api/readiness` is the dependency check: it connects, runs `SET LOCAL ROLE crest_app`, and
queries `schema_migrations` -- proving the runtime credential and role-switch both work, without
leaking connection strings, SQL error text or table names to the caller. It returns `{"status":"ok",
"db":"ok","migrations":"current","storage":"configured"}` or a 503 with generic `unavailable`/
`pending`/`unconfigured` sub-statuses. Keep those responses this minimal if extended further.
