# Staging Setup: Connecting a Real PostgreSQL/Supabase Environment

This is the exact procedure for taking Crest Livestock from "verified on PGlite" to "verified on a
real hosted PostgreSQL/Supabase database." **This entire procedure has been executed for real**
against a dedicated Crest Livestock Supabase project (ref `upllftxmmlrojewlptkv`, Postgres 17.6,
`eu-west-1`) -- see `docs/POSTGRESQL_STAGING_HANDOFF.md` for full results. This document is written
so the next run (a fresh project, a password rotation, a second environment) reproduces it exactly.

## Important: Supabase's pooler requires a project-ref suffix on every role, not just `postgres`

The direct database host (`db.<project-ref>.supabase.co`) is **IPv6-only** on new Supabase projects
without the paid IPv4 add-on. If your environment has no outbound IPv6 (common in sandboxes/CI),
`getaddrinfo ENOTFOUND` is the symptom. Use the **connection pooler** instead (Project Settings ->
Database -> Connection Pooling, "Session pooler", port 5432, host like
`aws-<n>-<region>.pooler.supabase.com`) -- but the pooler (Supavisor) is shared across many Supabase
projects on that endpoint and needs to know which tenant/project a connection belongs to. It infers
this from the **username**, which must be suffixed with the project ref for **every** role, not only
`postgres`: connect as `crest_runtime.<project-ref>`, not `crest_runtime`. Omitting the suffix
produces `(ENOIDENTIFIER) no tenant identifier provided (external_id or sni_hostname required)` --
and confusingly, the *first* connection or two on a fresh pool can still succeed before this
surfaces, so do not conclude the username is fine just because one query worked. This applies to
`DATABASE_URL`, `MIGRATION_DATABASE_URL`, `TEST_DATABASE_URL` and `RUNTIME_DATABASE_URL` alike
whenever they go through the pooler.

Do not point any of this at a database with real farm data. Use a dedicated dev/staging project.

## 0. What you need before starting

- A PostgreSQL 16+ server. A dedicated Supabase project's Postgres works. Do not reuse an existing
  Supabase project that has unrelated data/tenants in it -- create a new one.
- Two distinct credentials once the project exists:
  1. An **administrative** connection string: Supabase's `postgres` role, via the **session
     pooler** (Project Settings -> Database -> Connection Pooling -> "Session pooler", port 5432) --
     use the pooler, not the direct `db.<ref>.supabase.co` host, unless your environment has
     confirmed outbound IPv6 (see the pooler note above). Username must be `postgres.<project-ref>`.
  2. Nothing else yet -- the **runtime** credential is created by this procedure, not supplied by
     Supabase.
- Node 22.12+, this repository, `npm ci` already run.

## 1. Create the project (manual, one time)

Do this in the Supabase dashboard (or `mcp__claude_ai_Supabase__create_project` if driving it from
an agent session that has already confirmed cost with you, and only against an account/org you
actually intend to use for this project -- do not reuse a project belonging to unrelated work): a
new organization/project dedicated to Crest Livestock, region of your choice, a generated database
password you store in your secret manager. Wait for it to become `ACTIVE_HEALTHY`. Note the project
ref and the **session pooler** connection string (Project Settings -> Database -> Connection
Pooling).

## 2. Set `.env.local` for migration

```dotenv
CREST_DEMO_MODE=true
DEMO_ORGANIZATION_SLUG=crest-demo
DATABASE_DRIVER=postgres
MIGRATION_DATABASE_URL=postgresql://postgres.<project-ref>:<project-db-password>@<pooler-host>:5432/postgres
# DATABASE_URL is set in step 4, after the runtime role exists.
SESSION_SECRET=<generate: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))">
```

`<pooler-host>` looks like `aws-1-eu-west-1.pooler.supabase.com` -- copy it exactly from your
project's Connection Pooling page; the AWS account number/region segment varies by project.

Supabase's default database is named `postgres` (not `crest`); the migrations do not create or
require a differently-named database, so this is fine.

## 3. Run migrations and verify

```sh
npm run db:migrate
```

Expected: "Migrations applied and checksums verified." with all of 001 through 009 listed. Run it a
second time immediately -- it must report the same result with zero new rows applied (idempotency;
`schema_migrations` checksums are re-verified, not re-run). If a checksum mismatch error appears, a
migration file was edited after being applied somewhere -- do not silence this, find out why.

Then confirm structurally:

```sql
select name, checksum, applied_at from schema_migrations order by applied_at;
-- expect 9 rows, 001_foundation.sql .. 009_expansion_integrity_hardening.sql
select rolname, rolsuper, rolbypassrls, rolcanlogin from pg_roles where rolname = 'crest_app';
-- expect: crest_app | f | f | f
```

(The column is `name`, not `migration_name` -- verified against a real project this session.)

## 4. Provision the least-privilege runtime role

```sh
$env:MIGRATION_DATABASE_URL='postgresql://postgres.<project-ref>:<project-db-password>@<pooler-host>:5432/postgres'
$env:RUNTIME_ROLE_PASSWORD='<generate a separate 32+ char secret, different from the admin password>'
npm run db:provision-runtime
```

This creates (or resets) `crest_runtime`: `LOGIN`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`,
`NOBYPASSRLS`, `NOINHERIT`, granted membership in `crest_app` only. `NOINHERIT` means
`crest_runtime` has zero table privileges of its own until a transaction explicitly runs
`SET LOCAL ROLE crest_app` -- exactly what every service method in `src/server/*.ts` already does.
The script itself asserts these attributes after creating the role and fails loudly if any
invariant is violated; it never prints the password.

Now set the runtime credential -- remember the pooler needs the project-ref suffix on
`crest_runtime` too, exactly like `postgres.<project-ref>` above:

```dotenv
DATABASE_URL=postgresql://crest_runtime.<project-ref>:<runtime-password>@<pooler-host>:5432/postgres
```

`DATABASE_URL` (runtime) and `MIGRATION_DATABASE_URL` (admin) must never be the same credential in
a real environment, and `DATABASE_URL` must never be sent to the browser or a client bundle --
`NEXT_PUBLIC_*` variables are the only ones Next.js exposes client-side and this is deliberately not
one of them.

## 5. Verify the runtime role directly (adversarial)

```sh
$env:RUNTIME_DATABASE_URL='postgresql://crest_runtime.<project-ref>:<runtime-password>@<pooler-host>:5432/postgres'
npm test -- tests/runtime-role.test.ts
```

This is skipped by default (no `RUNTIME_DATABASE_URL`) so it never silently no-ops without you
noticing -- a real run against a real server must show 5 passed, not 5 skipped. It proves, against
the actual hosted server: `crest_runtime` cannot `CREATE TABLE`, cannot read tenant tables without
`SET ROLE crest_app`, has no bypass attribute, and that the role reverts after each transaction.
Forgetting the `.{project-ref}` suffix here specifically produces `ENOIDENTIFIER`, not a permission
error -- don't mistake one for the other.

## 6. Full suite against the hosted database

```sh
$env:TEST_DATABASE_URL='postgresql://postgres.<project-ref>:<project-db-password>@<pooler-host>:5432/postgres'
npm test
Remove-Item Env:TEST_DATABASE_URL
```

Expect the same pass counts as PGlite (see `docs/POSTGRESQL_STAGING_HANDOFF.md` for the exact
baseline verified against the real project this session: 115 passed, 0 failed, same as PGlite, plus
5 more once `RUNTIME_DATABASE_URL` is also set for step 5's test file). This run took roughly 9.5
minutes against the pooler (network round-trips per query dominate versus PGlite's sub-second
in-process calls) -- budget for that, it is not a hang. This runs every adversarial cross-tenant/RLS/pool-isolation
test in `tests/*.ts` against the real server, including `tests/database.test.ts`'s
"pooled connections never leak tenant context between interleaved concurrent requests" test, which
is the closest this repository gets to Phase 5 (connection pool / session context safety) without a
production-scale load test.

**Important:** this reuses the `postgres` database and creates/drops test fixtures inside it
(organizations named `Test A`/`Test B`/etc. with random slugs). Point it at a disposable
project/database, never at one with real farm data, and never at production.

## 7. Application smoke test against the hosted database

```sh
npm run db:seed:admin
npm run build
npm start
```

(`CREST_LOCAL_PRODUCTION_TEST` is not needed here since `DATABASE_DRIVER=postgres`, not `pglite`.)
Sign in with the seeded admin account at `http://127.0.0.1:3000/login` and walk the golden path:
farm -> zone -> pen -> event -> count -> reconciliation; then tasks, cycles, economics, sensors,
pen layout/placement, farm map -- see `docs/POSTGRESQL_STAGING_HANDOFF.md`'s workflow checklist for
the full list to exercise and record results against.

## 8. PostGIS (optional, after everything above is green)

```sql
create extension if not exists postgis;
select postgis_full_version();
```

Supabase projects generally allow this without special permission. If it succeeds, see
`docs/SPATIAL_ARCHITECTURE.md` for the migration (`010_postgis_spatial_foundation.sql`) plan before
writing it -- do not modify migrations 001-009 to add PostGIS.

## 9. CI

`.github/workflows/foundation.yml` already runs a real PostgreSQL 16 service container (not
Supabase) for every push/PR: it migrates, provisions `crest_runtime` via this same script, runs the
runtime-role adversarial test, runs the full suite with `TEST_DATABASE_URL`, then builds and runs
Playwright against local PGlite. This gives every commit a real-Postgres RLS/role gate without
needing Supabase credentials in CI. Point CI at a real Supabase branch/project additionally only if
you want pre-merge verification against Supabase's specific Postgres build; the generic `postgres:16`
service container already proves the schema/roles/RLS are correct on stock PostgreSQL.

## Rollback / re-run safety

Nothing here is destructive to an existing correctly-provisioned environment: migrations skip
already-applied files, `db:provision-runtime` is idempotent (resets password/attributes but keeps
the same role and its `crest_app` grant), and `db:seed`/`db:seed:admin` are idempotent by design
(see `docs/DEVELOPMENT.md`). If you need to start over, drop the project and repeat from step 1 --
do not attempt to hand-edit `schema_migrations`.
