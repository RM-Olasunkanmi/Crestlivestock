# Crest Livestock Foundation Handoff

Date: 2026-09-13. Repository: `C:\Users\DELL-PC\Desktop\CrestLvestock\Crest-Livestock-main`.

## What I Implemented

- Conventional Next.js 16.3.5 / React 19.2.4 / strict TypeScript application, separate from the generated handoff.
- Persistent farm, zone and pen creation/navigation.
- Append-only signed population ledger, independent physical observations and explicit linked reconciliation.
- Zod service validation, PostgreSQL constraints, per-pen transaction serialization, retry-safe evidence UUIDs and consistent snapshot reads.
- PostgreSQL server adapter and file-backed embedded PostgreSQL (PGlite) local adapter, real migrations and non-destructive DEMO seed.
- Database RLS foundation with a restricted runtime role and a deliberately gated unauthenticated local DEMO resolver.
- Responsive UI, domain/database/RLS tests, full browser journeys and an actual application-process restart test.
- Lightweight GitHub Actions CI, reproducible environment example and setup/domain/architecture documentation.

## Architecture Now

`src/app` renders the application and receives forms through server actions. `src/domain` defines schemas/rules. `src/server/livestock.ts` is the application/data-access boundary. It establishes transaction-local tenant context and switches to the restricted `crest_app` role before operational SQL. Database triggers and composite foreign keys enforce the rules independently of client input.

`pg` connects to ordinary PostgreSQL. PGlite executes the migrated PostgreSQL schema locally and stores development files in `.data/crest`. PGlite is single-process local DEMO infrastructure, not a multi-instance deployment choice.

The existing `Spatial livestock intelligence platform-handoff/` and `ai-product-studio-template/` were preserved in place. The generated prototype is not imported or served by the new application. Audit files remain reference evidence; this handoff and `ARCHITECTURE.md` describe the new executable foundation.

## Database Schema Added

Six domain tables:

1. `organizations`: UUID, name, unique slug, structural DEMO flag, timestamps.
2. `farms`: organization ownership, name/code/description, active/inactive status, timestamps.
3. `zones`: organization/farm ownership, name/code/description, timestamps.
4. `pens`: organization/zone ownership, name/code/species, optional capacity, status, timestamps.
5. `population_events`: request UUID, sequence, tenant/pen, type, signed quantity, occurred/recorded times, source/note, optional reconciliation observation FK.
6. `physical_count_observations`: request UUID, tenant/pen, observed count/time, recorded time, source/note, expected-at-observation snapshot and ledger version at recording.

Also `schema_migrations` for migration checksums and application times. Composite foreign keys enforce same-tenant parents and count references; chronological/history indexes, unique scoped codes, one opening per pen, one reconciliation per observation and range/sign constraints are included.

## Migrations Added

- `db/migrations/001_foundation.sql`: hierarchy/evidence tables, constraints/indexes, immutable evidence triggers, event/count validation, `crest_app` role and ENABLE/FORCE RLS policies on all six domain tables.
- `db/migrations/002_evidence_version_and_demo_lookup.sql`: observation ledger-version snapshots, protection against stale equal-timestamp reconciliation, narrow DEMO organization lookup available to restricted runtime role.

Both applied locally. Reruns verify checksums and do not reset anything. Fresh migration execution is exercised repeatedly in integration tests. Existing observations upgraded by migration 002 receive version zero; preserve them and record a fresh count if reconciliation is needed. Never modify an applied migration to bypass the checksum check.

## Persistent Workflows

- Create/open farm -> create/open zone -> create/open pen.
- Record opening balance, acquisition, birth, mortality, sale, slaughter or explained adjustment.
- Derive expected population from all ledger rows.
- Record physical counts without changing the ledger.
- Compare current expected population, latest observed count and clearly labeled historical observation variance.
- Confirm an explicit reconciliation linked to an eligible count; reject stale/reused/mismatched counts.
- Retry the identical event/count UUID without duplicate evidence; reject reuse with changed payload.
- Refresh, navigate away/back, stop/start the application and retain both ledger and observations.

The initial local seed has one DEMO organization, one farm, one zone, two pens, two population events and one physical observation. Seed reruns do not restore/reset baseline values. Browser testing uses its own `.data/e2e`, separate from `.data/crest`.

## UI Routes Added or Changed

- `/`: farm list and create-farm form.
- `/farms/[id]`: farm detail, zones and create-zone form.
- `/zones/[id]`: zone detail, pens and create-pen form.
- `/pens/[id]`: expected/observed metrics, event/count forms, reconciliation and latest 50 rows of each evidence history.
- Invalid paths/UUIDs and missing tenant-owned entities show a not-found view; configuration/database failures show recovery guidance and log server details.

These URLs are implemented by a small catch-all route with explicit segment validation, shared view components and a dedicated `PenView`. No prototype URLs were modified.

## Tests Added

- `tests/population.test.ts`: **9 domain tests** covering empty/opening/addition/removal calculations, intermediate negative totals, opening placement, sign validation, correction requirements, numeric validation and future timestamps.
- `tests/database.test.ts`: **16 integration/persistence tests** covering actual migrations, seed reruns, hierarchy, ledger/count separation, explicit reconciliation, stale/equal-time reconciliation, competing removals, append-only triggers, idempotency, tenant RLS, no-context denial, DEMO-only resolution and database close/reopen persistence.
- `tests/e2e/population.spec.ts`: one complete journey executed at **4 viewport widths** (375, 768, 1440, 1920px). Creates hierarchy, opening and acquisition, physical count, refresh, reconciliation, impossible removal rejection, navigation away/back, viewport fit and page-error checks.
- `tests/e2e/restart.spec.ts`: **1 separate browser test** writes to a temporary file-backed database through the production application, stops its process, starts a new one, reloads and verifies event/count persistence.

## Verification Results

Final code verification completed on Windows with Node **24.21.0**, npm **11.19.0**, Chromium **145.0.7632.6**.

| Command / check | Result |
| --- | --- |
| `npm install` and lockfile generation | Passed; initial advisories fixed through patched Vitest and lockfile updates |
| `npm ci` | Passed from final lockfile: 402 packages installed, 403 audited, 0 vulnerabilities; typecheck passed again afterward |
| `npm run lint` | Passed, zero errors/warnings |
| `npm run typecheck` | Passed |
| `npm test` | **25 passed, 0 failed, 0 skipped**, 2 files |
| `npm run db:migrate` | Both migrations applied; repeat checksums passed |
| `npm run db:seed` | Passed; rerun preserved existing DEMO organization/evidence |
| `npm run build` | Passed; optimized Next production build, dynamic application route |
| `npm run test:e2e` | **5 passed, 0 failed, 0 skipped**; final run about 60 seconds |
| Mobile verification | Complete 375px journey passed; no horizontal overflow; visible fields/buttons fit viewport; screenshot visually inspected |
| Application restart | Browser-written event and count survived actual production process stop/start |
| `npm audit` | **0 vulnerabilities** at verification time |
| Standalone PostgreSQL server | Not executed locally: no PostgreSQL server, psql or Docker available |
| Supabase/Auth/JWT RLS | Not configured or tested |
| GitHub Actions | Workflow added, not remotely executed in this extraction |

The first browser runs exposed a label accessible-name mismatch and an asynchronous navigation assertion; both were fixed. Final tests above have no failures. Application servers launched by verification were stopped afterward; start locally with `npm run dev` or `npm start` after a build.

## Known Problems

1. **Release blocker:** no authentication, organization memberships, roles, verified sessions or actor attribution. Only explicitly enabled synthetic DEMO operations are supported.
2. **Release blocker:** no hosted PostgreSQL/Supabase environment, production credentials, deployment, backup/restore rehearsal or observability. `pg` and PostgreSQL-server CI paths have not been exercised in this machine's environment.
3. Git is not installed and no `.git` existed in this extraction. No repository initialization, commits, remote or GitHub run was possible. Existing user files were preserved.
4. The RLS context is established by a trusted server, not by verified user membership yet. Anyone deliberately exposing this local DEMO server would expose its selected synthetic tenant. Loopback scripts are not authentication.
5. PGlite must have one process per data directory. Stop the server before migrations/seed. Do not deploy it to ephemeral/serverless storage or use it across replicas.
6. The migration/admin role needs role-creation and BYPASSRLS privileges; the demo lookup is narrowly SECURITY DEFINER. A runtime login must be non-owner/NOBYPASSRLS and granted only membership in `crest_app`. Hosted Supabase privileges need explicit verification.
7. UI evidence histories show the latest 50 rows, while population sums all rows. There is no pagination/export yet. All dates are explicitly UTC; no farm-local timezone UI.
8. No editing/deactivation UI for farm/zone/pen, observation-supersession relationship, transfer workflow or authoritative spatial geometry. Capacity is descriptive rather than an enforced ceiling.
9. Failed form submissions display errors but React form reset can clear input fields; the existing `saved=1` URL banner describes the prior confirmed save. Improve preservation of failed input and per-submission feedback before field acceptance.
10. Accessibility verification covers semantics, viewport fit, visible focus styling and browser journeys, not a formal accessibility audit or assistive-technology certification. Touch hardware/Safari/Firefox were not exercised.
11. Database administrative DDL can override/drop evidence constraints. This is append-only ordinary operation, not cryptographic tamper evidence or a compliance archive.
12. The migration SQL splitter deliberately supports the syntax currently in use (line comments, single quotes, `$$` bodies). Broader SQL syntax needs a proper parser or driver execution boundary update.

## Environment Requirements

- Node 22.12+ (24 verified), npm; Chromium installation for Playwright.
- `.env.local` from `.env.example`; the local ignored file is already configured in this workspace and contains no secrets.
- Local mode: `CREST_DEMO_MODE=true`, `DEMO_ORGANIZATION_SLUG=crest-demo`, `DATABASE_DRIVER=pglite`, `PGLITE_DATA_DIR=.data/crest`.
- PostgreSQL mode: `DATABASE_DRIVER=postgres`, private `DATABASE_URL`, separate `MIGRATION_DATABASE_URL`; administrative migration/seed role and restricted runtime login as documented in `DEVELOPMENT.md`.
- Optional `TEST_DATABASE_URL` points only at a disposable database; tests create schema/roles/fixtures.
- Browser test ports 3100 and 3101 must be free. Application defaults to loopback port 3000.

## Authentication / RLS Status

**RLS foundation implemented and tested in embedded PostgreSQL; real user authorization is not implemented.**

Each service transaction sets `crest_app` and transaction-local `crest.organization_id`. Six tables use matching read/write tenant policies with FORCE RLS. The role lacks superuser/bypass privileges and ordinary evidence modification grants. Tests prove direct unfiltered foreign-tenant reads are empty, foreign-tenant writes fail and missing context fails closed. Composite hierarchy FKs also prevent cross-tenant parent links.

The temporary resolver accepts only a server-configured DEMO slug. No actor is invented. Replace that resolver with a verified session + active membership boundary before enabling real organizations. Supabase anonymous/authenticated clients currently have no app grants or JWT membership policies. Never solve identity by accepting a browser organization ID or exposing the private database login.

## Files That Matter Most

- `src/server/livestock.ts`: tenant-scoped use cases and transaction boundaries.
- `src/server/context.ts`: explicit temporary DEMO resolver; first replacement point for auth.
- `src/server/database.ts`: pg/PGlite adapters and environment errors.
- `src/domain/population.ts`: schemas, signed quantities and domain calculation.
- `db/migrations/001_foundation.sql`, `002_evidence_version_and_demo_lookup.sql`: authoritative database constraints/RLS.
- `src/server/migrations.ts`, `src/server/seed.ts`, `scripts/migrate.ts`, `scripts/seed.ts`.
- `src/app/[[...path]]/page.tsx`, `pen-view.tsx`, `view-components.tsx`, `record-form.tsx`, `actions.ts`, `globals.css`.
- `tests/database.test.ts`, `tests/population.test.ts`, `tests/e2e/*.spec.ts`.
- `package.json`, `package-lock.json`, `.env.example`, `playwright.config.ts`, `vitest.config.mts`.
- `.github/workflows/foundation.yml`, `docs/ARCHITECTURE.md`, `docs/DOMAIN_MODEL.md`, `docs/DEVELOPMENT.md`.

## What I Intentionally Did Not Implement

Full prototype port, dashboards, tasks, cycles, economics, IoT/sensors, environmental histories, GIS/geometry, AI, transfers, offline sync, user administration, production deployment or backup tooling. No legacy prototype bug repair was attempted. Cycles/economic defects are documented as future invariant requirements rather than falsely marked fixed.

## Recommended Next Steps

1. Install Git, establish a repository baseline preserving the prototype and foundation, and connect a remote so the CI PostgreSQL service gate can run. Inspect working tree/history before committing.
2. Provision a dedicated PostgreSQL/Supabase development environment and verify both migrations and the existing suite with `TEST_DATABASE_URL`; verify least-privilege runtime credentials.
3. Implement authentication + organization memberships + role authorization + evidence actor attribution in new migrations and the context/service boundaries.
4. Test unauthenticated requests, membership revocation, forged organization selection, cross-tenant URLs/actions, role-forbidden writes and connection-pool context isolation using real server PostgreSQL and authenticated browser sessions.
5. Preserve failed form input and replace the persistent URL success banner with per-submission feedback; add a regression journey.
6. Obtain operator approval for chronological ledger, signed quantities, count freshness/reconciliation, species and hierarchy vocabulary before task/cycle expansion.

## Best Next Task

**Deliver a verified authenticated organization-membership vertical slice on PostgreSQL/Supabase.**

Acceptance: a real signed-in user can operate only within active memberships; anonymous and revoked users cannot read/write; two organizations cannot access each other's farms, pens or evidence through forged URLs/actions; workers/managers have explicit write permissions; every new event/count records its authenticated actor; existing synthetic records remain honestly unattributed; all current ledger/persistence/mobile tests stay green. Remove real-data dependence on `demoService()` without weakening transaction-local scoping or database constraints.

## Commands for the Next Engineer

From `Crest-Livestock-main/`, with the application stopped:

```sh
npm ci
# On a fresh clone, copy .env.example to .env.local first.
npm run db:migrate
npm run db:seed
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run dev
```

Open `http://127.0.0.1:3000`. For server database testing, set a disposable `TEST_DATABASE_URL` in the shell, then `npm test`; see `DEVELOPMENT.md` for PowerShell syntax and PostgreSQL role provisioning. Do not run migration/seed against `.data/crest` while the app owns that embedded database.

## Any Decisions the Next Engineer Should NOT Reverse Without Good Reason

- Keep the prototype as reference; never make generated dynamic execution the production runtime.
- Keep expected population ledger-derived and quantities signed everywhere.
- Keep counts independent and immutable; reconciliation must be explicit, linked and concurrency-checked.
- Keep per-pen serialization and snapshot-consistent views. Transfers require an atomic two-pen design.
- Keep organization ownership in composite constraints and fail-closed RLS; do not rely on UI filters or unverified browser tenant IDs.
- Keep migration history/checksums and non-destructive seed reruns. No operational reset button.
- Keep synthetic data explicitly labeled; do not backfill invented actor identities.
- Keep PGlite local-only and PostgreSQL the deployment database target.
- Keep the 375px full workflow and restart-persistence tests as regression gates.
