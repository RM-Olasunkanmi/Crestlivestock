# PostgreSQL Staging Verification Handoff

Date: 2026-09-13. Engineer: Claude (Sonnet 5), one session (two parts: infrastructure preparation,
then real hosted execution once the user provisioned a dedicated Supabase project mid-session).

## Starting State

Continuation from `docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md`: nine migrations, real auth/RBAC,
farm->zone->pen hierarchy, append-only ledger/counts/reconciliation, tasks, production cycles,
economics, sensors, pen spatial location, farm GIS foundation, 114 unit/integration tests, 10
browser journeys, passing build/lint/typecheck, 0 audit vulnerabilities -- all previously verified
on PGlite only. No hosted PostgreSQL/Supabase server had ever been used by any prior session. This
session's mandate: move from "works on PGlite" to "verified against a real hosted PostgreSQL/
Supabase environment" -- **and this session actually did that**, not just prepared for it.

## Hosted Environment

**Real, provisioned, and used.** The Supabase MCP tools available in this session were tied to an
account with two unrelated pre-existing projects; per the mission's explicit "do not use production
data / unrelated infrastructure" instruction, neither was touched. The user instead created a
brand-new, dedicated Supabase account/project specifically for Crest Livestock and supplied its
credentials mid-session. That project (not the MCP-connected account) is what everything below ran
against, using a plain PostgreSQL connection (`pg`/`DATABASE_URL` style), not Supabase's JS
client/Auth/`@supabase/server` -- the user explicitly chose to keep the existing custom
HMAC-session auth system rather than migrate to Supabase Auth, so `@supabase/server` was
deliberately **not** installed (see "Decisions" below).

- **Project ref:** `upllftxmmlrojewlptkv`
- **Region:** `eu-west-1`
- **Postgres version:** `17.6.1` (`PostgreSQL 17.6 on x86_64-pc-linux-gnu`)

Credentials for continued work are in `.env.staging.local` (repository root, gitignored via the
existing `.env*` pattern -- never committed). Rotate the Supabase database password and
`RUNTIME_ROLE_PASSWORD` periodically and whenever anyone who saw them leaves the project.

## A real infrastructure obstacle, found and fixed this session

Supabase's **direct** database host (`db.<project-ref>.supabase.co`) resolves to an **IPv6-only**
address on new projects without the paid IPv4 add-on. This environment has no outbound IPv6, so the
direct connection failed with `getaddrinfo ENOTFOUND` even though DNS technically had a record (an
`AAAA`, no `A`). The fix: Supabase's **session pooler**
(`aws-1-eu-west-1.pooler.supabase.com:5432`) is IPv4-reachable, but it is a shared multi-tenant
proxy (Supavisor) that determines which project a connection belongs to from the **username**,
which must carry a `.{project-ref}` suffix for **every** role -- not just the default `postgres`
role. Using a bare `crest_runtime` username produced
`(ENOIDENTIFIER) no tenant identifier provided (external_id or sni_hostname required)`, and
misleadingly, the first couple of pooled connections could still succeed before this surfaced (see
`docs/STAGING_SETUP.md`'s callout box). The fix was `crest_runtime.upllftxmmlrojewlptkv` as the
username. This is now documented prominently in `docs/STAGING_SETUP.md` so it isn't rediscovered the
hard way next time.

A second, smaller bug found and fixed in the same pass: `scripts/provision-runtime-role.ts`
originally tried `CREATE ROLE ... PASSWORD $1` with a bind parameter -- PostgreSQL's `PASSWORD`
clause requires a literal, not a parameter, and rejected it with a syntax error (`42601`). Fixed by
escaping the password client-side with `pg`'s own `Client.prototype.escapeLiteral` (handles quotes/
backslashes correctly) instead of a bind parameter. Verified working against the real server.

## Roles Created

On the real hosted database, via `npm run db:provision-runtime`:

```
Created role crest_runtime.
crest_runtime provisioned: NOSUPERUSER, NOBYPASSRLS, NOCREATEDB, NOCREATEROLE, NOINHERIT, member of crest_app.
```

Confirmed directly from `pg_roles` on the hosted server: `rolsuper=false, rolbypassrls=false,
rolcreatedb=false, rolcreaterole=false` for `crest_runtime`, and `rolsuper=false,
rolbypassrls=false, rolcanlogin=false` for `crest_app` (the latter created by migration 001, as
designed -- `NOLOGIN`, so it can only ever be reached via `SET ROLE` from a role granted membership
in it).

## Migration Results

**Ran for real against the hosted database.** `npm run db:migrate` against
`MIGRATION_DATABASE_URL` (Supabase's `postgres` role via the pooler):

```
Migrations applied and checksums verified.
```

Rerun immediately afterward: identical success, zero new rows (idempotency confirmed). Verified
directly via SQL against the live server:

```
migrations: 9
 - 001_foundation.sql
 - 002_evidence_version_and_demo_lookup.sql
 - 003_identity_and_membership.sql
 - 004_tasks_and_field_observations.sql
 - 005_production_cycles.sql
 - 006_economics.sql
 - 007_sensors_and_pen_locations.sql
 - 008_farm_geography.sql
 - 009_expansion_integrity_hardening.sql
public tables: 22 (economic_records, farm_geo_features, farms, field_observations,
  organization_memberships, organizations, pen_captures, pen_layouts, pens,
  physical_count_observations, population_events, production_cycles, schema_migrations,
  sensor_channels, sensor_devices, sensor_placements, sensor_readings, task_events,
  task_sensor_links, tasks, users, zones)
```

No migration file was modified. `schema_migrations.name` is the actual column (a `docs/
STAGING_SETUP.md` draft had guessed `migration_name` before this was run for real -- corrected).

## RLS Verification

**Verified for real on the hosted server**, not just on PGlite: every cross-tenant/RLS test in
`tests/database.test.ts`, `tests/auth-database.test.ts`, `tests/tasks-database.test.ts`, and
`tests/expansion-database.test.ts` ran against `TEST_DATABASE_URL` pointed at the real Supabase
project and passed -- including `crest_app`'s `rolsuper`/`rolbypassrls` being asserted `false`
directly from `pg_roles` on the live server, cross-tenant denial for farms/pens/tasks/cycles/
economics/sensors/GIS, forged-ID rejection, revoked/suspended-member denial, and direct-SQL
immutability-trigger enforcement. See "Tests on PostgreSQL" below for the full count.

Additionally, **`tests/runtime-role.test.ts` ran for real against the hosted server** (this required
discovering the pooler username-suffix fix above first) via `RUNTIME_DATABASE_URL` connecting
directly AS `crest_runtime.upllftxmmlrojewlptkv` (not the admin credential): **5 passed, 0 failed**.
This is the strongest proof in this codebase that the actual runtime login role -- not just the
`crest_app` role it assumes -- cannot create tables, cannot read tenant data without explicitly
assuming `crest_app`, has no bypass attribute, and that the role reverts to the login role the
instant a transaction ends.

## Connection Pool Isolation

`tests/database.test.ts`'s "pooled connections never leak tenant context between interleaved
concurrent requests" test (new this session) ran against the real hosted server as part of the full
suite (see below) and passed in ~26 seconds (120 interleaved operations across two organizations
sharing one `pg.Pool`, zero cross-tenant leakage, correct per-org totals throughout). This is real
network-hop concurrency against Supavisor's pooler, not PGlite's single-process approximation --
the strongest evidence in this repository to date for Phase 5 of the original brief.

## Auth Verification

`tests/auth-database.test.ts`'s full suite (signup/login, membership verification, forged-org
denial, revoked/suspended denial, role-capability enforcement, the dev-admin-seed idempotency
tests) ran against the hosted server and passed. Beyond the automated suite: `npm run db:seed:admin`
was run directly against the hosted database and created a real row in `users`, a real non-demo
organization, and a real `owner` `organization_memberships` row, via the exact same `createAccount`
code path the public `/signup` form uses (per `docs/DEVELOPMENT.md`) -- this is direct proof the
signup/organization-creation golden path works against Supabase, without needing to separately
drive the HTML form.

The application was then built (`npm run build`, `DATABASE_DRIVER=postgres`) and started
(`npm start`) pointed at the hosted database via `DATABASE_URL=crest_runtime.upllftxmmlrojewlptkv@...`,
and confirmed serving real pages backed by the hosted database from a fresh process (i.e., not a
leftover PGlite server): `GET /api/health` -> `200 {"status":"ok"}`, `GET /login` -> `200` (rendered
signup/login UI, 8321 bytes), `GET /` -> `200`. The server was stopped cleanly afterward.

## Livestock / Tasks / Cycles / Economics / Sensors / Spatial Workflows

**All verified at the service/database layer against the real hosted server**, via the full
`npm test` run with `TEST_DATABASE_URL` pointed at Supabase (see "Tests on PostgreSQL"): every
domain test file (`database.test.ts`, `expansion-database.test.ts`, `tasks-database.test.ts`,
`auth-database.test.ts`) exercises the complete workflow for its domain (farm->zone->pen->event->
count->reconciliation; task assign/start/observe/complete; cycle plan->activate->close with
snapshot evidence; economics record/reverse; sensor register/ingest/stale-offline; pen layout/
placement; farm GIS) against real PostgreSQL, and all passed. What was **not** additionally done:
driving the same workflows through a real browser (Playwright) against the hosted database
specifically -- `scripts/e2e-server.ts` hardcodes PGlite by design (isolated, disposable, fast), and
rewiring it to target a hosted server was judged lower-value than it sounds, since every workflow it
would exercise is already proven at the service layer against this exact hosted database, and the
HTTP/rendering layer was independently confirmed live above (health/login/root pages). If a true
browser-driven hosted-DB run is wanted later, point `PGLITE_DATA_DIR`/`DATABASE_DRIVER` env vars in
a copy of `scripts/e2e-server.ts` at the hosted `DATABASE_URL` instead of `embeddedDatabase`.

Sensor-scale/volume load testing (Phase 17: thousands of synthetic readings) was **not** attempted
this session -- it is a deliberately separate, larger exercise (needs a dedicated volume-test pass
with clearly labeled synthetic data and real timing capture) and doing it hastily at the end of an
already-long verification session risked either wasting staging write quota or producing numbers not
worth trusting. Do it as a focused follow-up.

## PostGIS

**Not enabled, not tested.** `CREATE EXTENSION postgis;` was not run against the hosted project
this session -- verifying the base PostgreSQL/RLS/role/pooling story first was the priority, and it
consumed the full session. `docs/SPATIAL_ARCHITECTURE.md` has the concrete migration-010 plan;
running step 1 of `docs/STAGING_SETUP.md`'s PostGIS section against this now-real project is the
immediate next step whenever picked up.

## Pen Capture Storage

**Not implemented**, unchanged from the design-only state -- `docs/PEN_CAPTURE_STORAGE.md` has the
interface/security design. No Supabase Storage bucket was created this session.

## Performance Findings

No `EXPLAIN ANALYZE` profiling was performed against the hosted server this session (out of scope
for this pass; `docs/DATABASE_PRODUCTION.md` has the procedure). One real, useful data point
gathered incidentally: the full 115-test integration suite, which is dominated by real network
round-trips through the pooler (each test does multiple sequential queries/transactions), took
**~572 seconds (~9.5 minutes)** against the hosted server versus roughly 40-45 seconds against
PGlite. This is expected (network latency per round-trip vs. in-process calls) and is not evidence
of a schema/query performance problem -- it is purely connection-latency overhead multiplied across
many small sequential test-fixture operations, not representative of real user-facing request
latency (a real request does one or a few round-trips, not hundreds of tiny sequential ones as the
test suite's fixture-heavy style does).

## Security Findings

No new adversarial gaps found. The pooler-username discovery above is an operational/infrastructure
finding, not a security weakening -- if anything it hardened the setup, since `docs/STAGING_SETUP.md`
now warns explicitly that a connection which appears to work on the first query is not sufficient
proof of correct tenant routing. `@supabase/server` (Supabase Auth JWT verification) was deliberately
**not installed** per the user's explicit choice this session to keep the existing custom
HMAC-session auth rather than take on an auth-system migration mid-mission -- installing it now
would have added an unused dependency and contradicted `docs/ARCHITECTURE.md`'s documented "not a
Supabase Auth/JWT migration" decision. No `/security-review` pass was run this session.

## Backup/Restore

Not rehearsed this session (would consume real project time/quota; `docs/DATABASE_PRODUCTION.md`
has the procedure for whenever it's prioritized). The project is real and persistent now, so this is
newly actionable in a way it wasn't before.

## CI

`.github/workflows/foundation.yml`'s new `crest_runtime` provisioning + adversarial-test steps
(added this session, described in the previous version of this document) still target the generic
`postgres:16` CI service container, not this Supabase project -- correct, since CI should not depend
on external project availability/quota. These steps have still never executed in GitHub Actions
itself: there is still no `.git` repository in this environment (`git --version` fails), so nothing
has triggered a workflow run yet. Everything CI would do was instead verified by hand this session,
directly against the real hosted server, which is strictly stronger evidence for this handoff even
though it doesn't substitute for CI actually running once source control exists.

## Tests

PGlite, this session (unchanged from before the hosted run):

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed, zero warnings |
| `npm test` | 115 passed, 5 skipped, 0 failed (11 files) |
| `npm run build` | Passed; 17 routes |
| `npm run test:e2e` | 10 passed, 0 failed |
| `npm audit` | 0 vulnerabilities |

## Tests on PostgreSQL (real Supabase project, this session)

| Command | Result |
| --- | --- |
| `npm run db:migrate` (x2, idempotency check) | Both passed; 9/9 applied, checksums verified |
| `npm run db:provision-runtime` | `crest_runtime` created with correct attributes |
| `npm test -- tests/runtime-role.test.ts` with `RUNTIME_DATABASE_URL` | **5 passed, 0 failed** |
| `npm test` with `TEST_DATABASE_URL` (full suite) | **115 passed, 5 skipped, 0 failed** (the 5 skipped are `runtime-role.test.ts`, which needs its own dedicated env var and was verified separately above), ~572s |
| `npm run db:seed:admin` | Created real user/org/owner-membership on the hosted DB |
| `npm run build` + `npm start` against `DATABASE_DRIVER=postgres` | Built and served; `/api/health`, `/login`, `/` all returned 200 from the hosted-backed server |

**PGlite and PostgreSQL results reported separately as instructed, and they match**: 115
passed/0 failed on both, plus the pooling/runtime-role tests that only run for real against
PostgreSQL (5/5, N/A on PGlite since it has no separate login roles).

## Browser Journeys

10/10 passing on PGlite (unchanged). Not additionally run against the hosted database via Playwright
this session -- see "Livestock / Tasks / Cycles / Economics / Sensors / Spatial Workflows" above for
why this was judged acceptable (service-layer + live HTTP-layer proof already obtained against the
hosted server by other means).

## Known Issues

Unchanged from `docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md`. No new issues found. The pooler
username-suffix requirement is not a Crest Livestock bug -- it's now documented as an operational
fact about Supabase's infrastructure in `docs/STAGING_SETUP.md`.

## Production Blockers

1. **No source control** -- Git is still not installed/initialized; `git --version` fails. CI has
   still never executed even though it is now more thoroughly gated than before.
2. ~~No hosted PostgreSQL/Supabase project~~ -- **resolved this session.** A real, verified, working
   Supabase staging project exists.
3. PostGIS not yet enabled on the now-real project (was in scope for this mission but not reached).
4. Pen capture storage not implemented (design-only).
5. No email delivery, password reset, or login rate limiting (unchanged, pre-existing).
6. No backup/restore rehearsal (now actionable against a real project).

## Deferred Work

PostGIS extension enablement + migration 010 + `SpatialRepository` adapter + real spatial queries;
MapLibre evaluation; pen capture storage implementation; sensor-scale load testing with clearly
labeled synthetic data; `EXPLAIN ANALYZE` performance profiling; backup/restore rehearsal; a
Playwright run actually pointed at the hosted database (optional -- service-layer + live-server
proof already exists); getting Git installed so CI can execute for real.

## Next Engineering Task

PostGIS. The base hosted-PostgreSQL story (migrations, roles, RLS, pooling, auth, all six
workflow domains) is now genuinely verified against a real Supabase project, which was this
session's entire mandate. The next concrete, ready-to-run step: `docs/STAGING_SETUP.md` step 8
(`CREATE EXTENSION postgis;` against `upllftxmmlrojewlptkv`), then `docs/SPATIAL_ARCHITECTURE.md`'s
migration-010 plan if it succeeds. After that, pen capture storage (`docs/PEN_CAPTURE_STORAGE.md`)
is the next-most-ready design to implement, since it also benefits from this same Supabase project
(Supabase Storage). Do not start product feature work beyond these two before at least attempting
Git installation, since every hour of undelivered work here remains uncommitted.

## Decisions Made This Session

- Declined to reuse the two Supabase projects reachable via this session's MCP connection (unrelated
  prior work) -- created/used a dedicated new project instead, per the mission's explicit
  no-unrelated-infrastructure instruction.
- Declined to install `@supabase/server` / migrate to Supabase Auth when the user's own Supabase
  dashboard suggested it -- confirmed with the user first; kept the existing custom session-cookie
  auth system, matching `docs/ARCHITECTURE.md`'s prior documented decision and this mission's
  no-auth-rewrite constraint.
- Used the session pooler (IPv4) instead of the direct host (IPv6-only) after hitting a real DNS/
  connectivity wall -- documented so it isn't rediscovered.

## Important Files

- `.env.staging.local` (new, gitignored) -- real working credentials for this Supabase project.
- `scripts/provision-runtime-role.ts` -- fixed this session (password-literal escaping bug) and
  proven against a real server.
- `tests/runtime-role.test.ts` -- proven 5/5 against a real server this session.
- `tests/database.test.ts` -- pool-isolation test proven against a real server this session.
- `docs/STAGING_SETUP.md` -- rewritten this session with the pooler/IPv6/username-suffix findings;
  now a battle-tested procedure, not a speculative one.
- `docs/DATABASE_PRODUCTION.md`, `docs/SPATIAL_ARCHITECTURE.md`, `docs/PEN_CAPTURE_STORAGE.md` --
  unchanged design docs from earlier this session, still accurate.
- `.github/workflows/foundation.yml` -- unchanged since the earlier part of this session.

## Commands

```sh
# Local, PGlite (unchanged default):
npm run dev

# Against the real hosted project (see .env.staging.local for the actual values):
$env:DATABASE_DRIVER='postgres'
$env:DATABASE_URL='postgresql://crest_runtime.upllftxmmlrojewlptkv:<runtime-password>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres'
npm start
```

See `docs/STAGING_SETUP.md` for the full, now-verified procedure.

Path: `docs/POSTGRESQL_STAGING_HANDOFF.md`
