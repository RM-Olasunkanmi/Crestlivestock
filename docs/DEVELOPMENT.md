# Crest Livestock Development

Run commands from the repository root (this extraction: `Crest-Livestock-main/`). Node.js 22.12+ is required; Node 24 was verified. Use the committed `package-lock.json` with `npm ci`.

## Local application without PostgreSQL tooling

1. Clone the repository, or open the supplied extraction. The original execution environment did not have Git installed; no Git initialization or commits were possible.
2. Run `npm ci`.
3. Copy `.env.example` to `.env.local` (PowerShell: `Copy-Item .env.example .env.local`; POSIX: `cp .env.example .env.local`). The example contains no secrets.
4. Run `npm run db:migrate`.
5. Run `npm run db:seed:admin` to create a real, authenticated development owner account (see "Development admin login" below).
6. Run `npm run dev`, then open **http://127.0.0.1:3000** and sign in at `/login` with that account.
7. Create a farm, zone and pen; record events and counts; refresh and verify their histories.
8. Stop with Ctrl+C. Restart `npm run dev`; the same `.data/crest` files contain the records.

PGlite creates the data directory automatically. It is a single-process development database: **stop the application before running migrations or seed against that directory**, and never run two servers against it. It is unsuitable for serverless, ephemeral filesystem or multi-instance deployment. Do not delete `.data/crest` to resolve an application error; it is the local evidence store. Tests use separate in-memory/temp databases and `.data/e2e` and never reset it.

### Development admin login

`npm run db:seed:admin` (`scripts/seed-admin.ts`) creates one real row in `users`, a non-demo
organization, and an `owner` `organization_memberships` row for it, using the same `createAccount`
path as `/signup` — same password hashing, same RLS-scoped membership. It is idempotent: if the
email already exists it changes nothing and just reports it, so it never duplicates the account or
touches any evidence. It refuses to run at all when `NODE_ENV=production`.

Default credentials (override with `DEV_ADMIN_EMAIL` / `DEV_ADMIN_PASSWORD` / `DEV_ADMIN_ORG_NAME` / `DEV_ADMIN_ORG_SLUG`):

| Field | Value |
| --- | --- |
| Email | `admin@crestlivestock.local` |
| Password | `CrestAdmin2026!` |
| Organization | `Crest Livestock Demo` |
| Role | `owner` |

This is a development-only account for exercising the real authenticated app locally. Never use
these credentials, or this script, against a production database.

### The CREST_DEMO_MODE synthetic organization

`npm run db:seed` (`scripts/seed.ts` / `seedDemo`) still exists as an internal seed/test helper: it
creates a synthetic `is_demo=true` organization with sample farms/pens/events, atomic and
idempotent exactly as before. It is used directly by unit tests, the restart e2e fixture setup, and
`scripts/e2e-server.ts`. What no longer exists is any *unauthenticated route* that served that
organization to a signed-out browser: every operational route now requires a real session via
`resolveContext`/`resolveTaskContext`, and a signed-out visitor is redirected to `/login`.
`CREST_DEMO_MODE=true` is still required to opt into the embedded PGlite driver (see
`configuredDatabase` in `src/server/database.ts`); it no longer has any effect on what an
unauthenticated request can see.

## Environment reference

| Variable | Required / meaning |
| --- | --- |
| `CREST_DEMO_MODE` | Must equal `true` to use the embedded PGlite driver locally (see `configuredDatabase`). Does not authenticate anyone and no longer exposes any route to signed-out visitors. |
| `DEMO_ORGANIZATION_SLUG` | Configured synthetic organization, normally `crest-demo`; required by resolver/seed. Never supplied by the browser. |
| `DATABASE_DRIVER` | Required: `pglite` or `postgres`. |
| `PGLITE_DATA_DIR` | Required for pglite; persistent directory relative to repository root, normally `.data/crest`. |
| `DATABASE_URL` | Required for postgres runtime; private server credential, never `NEXT_PUBLIC_*`. |
| `MIGRATION_DATABASE_URL` | Required for postgres migration/seed commands; separate administrative credential. |
| `TEST_DATABASE_URL` | Optional test-only admin connection to a **disposable** PostgreSQL database/cluster; tests create roles, tenants and schema. Shell/CI variable, not implicitly loaded by Vitest from `.env.local`. |
| `SESSION_SECRET` | Required for real (non-DEMO) sign-in: HMAC-signs the session cookie. Must be 32+ characters. Generate a real one per environment (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`); never commit a real value. Not needed for anonymous DEMO-only browsing. |

Next loads `.env.local`. Migration/seed scripts explicitly load it with `tsx --env-file=.env.local`. Tests intentionally do not use operational configuration. Missing driver/credentials produces a clear server error. Browser errors provide recovery guidance without leaking connection strings; inspect the terminal for configuration errors.

## PostgreSQL server setup

Use PostgreSQL 16+ (or a suitable dedicated Supabase development database). Create an empty dedicated database. Run migrations with an administrative role able to create `crest_app`, grant roles and bypass RLS for seed and the narrow demo lookup function. These migrations do not provision Supabase Auth or JWT policies; review hosted role permissions before use.

Set `.env.local`:

```dotenv
CREST_DEMO_MODE=true
DEMO_ORGANIZATION_SLUG=crest-demo
DATABASE_DRIVER=postgres
DATABASE_URL=postgresql://crest_runtime:REPLACE_ME@localhost:5432/crest
MIGRATION_DATABASE_URL=postgresql://postgres:REPLACE_ME@localhost:5432/crest
```

Run `npm run db:migrate` with the admin URL first. Then provision the runtime login using an administrator (choose the password through your secret-management process):

```sql
CREATE ROLE crest_runtime LOGIN PASSWORD 'REPLACE_ME' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT CONNECT ON DATABASE crest TO crest_runtime;
GRANT crest_app TO crest_runtime;
```

Run `npm run db:seed`, then `npm run dev`. `crest_runtime` must be able to SET ROLE `crest_app`; it must not own tables or possess BYPASSRLS. Migrations use the administrative URL; browser data access uses only the restricted role within transactions. Neither credential belongs in a client bundle.

Instead of the manual `CREATE ROLE` above, `npm run db:provision-runtime` (`scripts/provision-runtime-role.ts`) provisions this idempotently from `MIGRATION_DATABASE_URL` + `RUNTIME_ROLE_PASSWORD`, and asserts the resulting role has none of `rolsuper`/`rolbypassrls`/`rolcreatedb`/`rolcreaterole`. `tests/runtime-role.test.ts` (skipped unless `RUNTIME_DATABASE_URL` is set) connects directly as that role against a real server and proves it cannot bypass RLS. See `docs/STAGING_SETUP.md` for the full hosted-PostgreSQL/Supabase connection procedure and `docs/DATABASE_PRODUCTION.md` for the role model, backups and performance posture.

Migration 001 creates the cluster-level role, so use a dedicated cluster for a clean first run. A preexisting unrelated `crest_app` role is intentionally not silently reused. Resolve that explicitly with the database administrator. Migration reruns verify checksums and skip already applied files; add a new migration for changes. No automated destructive rollback is supplied.

## Verification commands

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

Linux may require `npx playwright install --with-deps chromium`. Playwright owns its production server on port 3100 and a restart-test server on 3101; keep both free. Build before browser tests. The standard journeys use `.data/e2e`, append unique fixture hierarchies, and preserve earlier runs. The restart test uses a temporary database and actually stops/starts a production application process after browser writes. Successful browser runs verify four viewport widths, no horizontal overflow, field fit, no page exceptions, refresh persistence, reconciliation and invalid-removal feedback. Screenshots: `test-results/*/pen-workflow.png`; failure traces are retained.

For the production-built local application:

```sh
npm run build
npm start
```

**Production-build local testing update:** PGlite is now rejected when `NODE_ENV=production`
unless `CREST_LOCAL_PRODUCTION_TEST=true`. For loopback-only `npm start` on Windows:
`$env:CREST_LOCAL_PRODUCTION_TEST='true'; npm start`. The browser test launchers set this themselves.
Never set that flag in a deployment: use PostgreSQL and real runtime/migration credentials.
`GET /api/health` is a cheap liveness probe with no database/storage access -- Render's deploy
health check. `GET /api/readiness` checks database/schema access as `crest_app` and returns only
`ok` or a 503 `unavailable`, with no connection details. Neither is an SLA/readiness certificate.

Both start scripts bind loopback. Do not expose the unauthenticated demo with a public reverse proxy or hostname override. The build can compile without a database connection; request-time dynamic pages still require migrated, seeded configuration.

For PostgreSQL-server integration tests, use a fresh disposable database. PowerShell:

```powershell
$env:TEST_DATABASE_URL='postgresql://postgres:LOCAL_TEST_PASSWORD@localhost:5432/crest_test'
npm test
Remove-Item Env:TEST_DATABASE_URL
```

These tests retain inserted fixtures and require administrative DDL permissions. They are never intended for a real farm database. CI declares a PostgreSQL 16 service and runs the same suite there as well as on PGlite. CI configuration is repository-controlled; actual GitHub execution requires a repository/remote.

## Trying real authentication locally

Every route is authenticated now: a signed-out visitor is redirected to `/login` from `/`,
`/tasks`, `/farms/...`, `/zones/...` and `/pens/...`. With the app running (`npm run dev`), either
run `npm run db:seed:admin` and sign in with that account (see "Development admin login" above), or
visit `/signup` to create your own account and organization. The signed-up user becomes `owner` of
a brand-new organization. From `/organizations/members` an owner/manager can add another *existing*
account (they must sign up first — there is no email delivery yet) by email and role. See
`docs/AUTHORIZATION_MODEL.md` for the full model and its current limits (no email invites, no
password reset, no login rate limiting).

## Before real deployment

Verified authentication + organization membership context + actor attribution + adversarial tests are now implemented (see `docs/AUTHORIZATION_MODEL.md`). What is still needed before real deployment: source control (Git is not installed in this environment — see `docs/SONNET_OVERNIGHT_HANDOFF.md`), a hosted PostgreSQL/Supabase staging instance with the runtime role provisioned per this document, backups/restore rehearsal, and operational deployment checks. Only then should tasks, cycles, economics or sensor APIs be added on top of this foundation. See `ASTRA_FOUNDATION_HANDOFF.md` and `docs/SONNET_OVERNIGHT_HANDOFF.md` for precise verification boundaries.
