# Crest Livestock Architecture

Implemented foundation, 2026-09-13. This document describes executable source, superseding the earlier proposed-only architecture. This is not a production release.

## Prototype and production source

`Spatial livestock intelligence platform-handoff/` remains untouched in its existing location. Its generated HTML, runtime, preview and journal are DESIGN / WORKFLOW / PRODUCT REFERENCE. The new application neither imports nor serves that generated runtime. There is no `new Function` application execution. The generic `ai-product-studio-template/` remains an unrelated process reference, not runtime source.

The new UI reuses the strongest concepts: restrained green operational styling, pen intelligence terminology, hierarchy navigation, explicit DEMO labeling, metric cards and evidence histories. It uses semantic forms, ordinary links, responsive grids and a wrapping top navigation rather than a fixed mobile sidebar.

## Technology and boundaries

- Next.js 16 App Router, React 19, strict TypeScript, conventional server rendering and server actions.
- Zod validates untrusted service inputs. The browser is never the validation or authorization authority.
- PostgreSQL relational schema, foreign keys, CHECK constraints, append-only triggers, RLS, transaction locks and repository-controlled migrations.
- `pg` is the PostgreSQL server adapter. PGlite runs the PostgreSQL engine in-process, with file-backed local persistence, for development and executable tests in environments without a PostgreSQL server. PGlite is explicitly gated to DEMO, single-process use; it is not the deployment database.
- Vitest exercises rules and actual migrated databases; Playwright exercises production-built routes.
- Plain CSS, no duplicate UI framework, ORM, microservices or generated-code bridge.

Data flow:

```text
Browser form -> Next server action -> demo context resolver
 -> LivestockService -> Zod -> tenant-scoped SQL transaction
 -> PostgreSQL constraints / RLS / triggers -> durable rows
 -> path revalidation -> server-rendered page
```

Pages never query the database directly. `LivestockService` accepts an explicit server-established organization ID and can be called by future route handlers, authenticated actions, jobs or ingestion endpoints. Infrastructure implements a small `Database` / `Sql` interface, not a generalized enterprise repository layer.

## Database and hierarchy

`Organization -> Farm -> Zone -> Pen -> {PopulationEvent, PhysicalCountObservation}`

Every descendant carries `organization_id`; composite foreign keys enforce that parent and child belong to the same organization. Farm codes are unique per organization, zone codes per farm, and pen codes per zone. IDs are database-generated UUIDs; evidence uses request UUIDs as stable retry keys. There are no hardcoded operational IDs.

`schema_migrations` records ordered migration names, SHA-256 checksums and application times. Migration execution is transactional and serialized. Never edit an already applied migration. The small SQL splitter supports this repository's single-quoted literals, line comments and `$$` bodies; use those conventions when adding SQL, or replace it with a PostgreSQL-aware parser if migration syntax expands.

Migrations create `crest_app` as a NOLOGIN, NOSUPERUSER, NOBYPASSRLS role with SELECT and narrowly scoped INSERT grants. No operational UPDATE, DELETE or TRUNCATE grants exist. Append-only triggers additionally reject evidence UPDATE/DELETE for administrative SQL. Administrative schema owners can still deliberately change/drop the schema; this is not a tamper-proof compliance archive.

## Ledger, observations and concurrency

Quantity is **signed everywhere**. Additions are positive, removals negative, corrections either. Expected population is SQL `SUM(quantity)`, never a mutable column or hidden cache. Empty ledger means zero. Ordinary events are chronological by `occurred_at`, with a database sequence for equal-time ordering. Future events and totals outside 0..2,147,483,647 are rejected. Late-discovered changes use a current-time adjustment with a reason rather than silently inserting earlier inventory history.

Each pen has a transaction-scoped advisory lock shared by event and count writes. Services acquire it before reading retry state; database triggers acquire the same lock for direct inserts. Writes use READ COMMITTED. Pen views use a REPEATABLE READ, read-only snapshot so totals and displayed histories cannot come from different commits.

Physical counts append observed count, observed/recorded timestamps, source and note. A database trigger stores the ledger-derived expected population **at the observation time, as known when recorded**, plus the then-current ledger sequence. This is immutable historical evidence, not a current-population cache. Historical counts are permitted; the UI labels snapshot variance separately from current expected population.

Reconciliation explicitly appends an event linked by composite FK to a count in the same pen/tenant. It requires a reason, the exact observed-minus-current-expected delta, the observation timestamp, a count at/after the latest event, and an unchanged ledger sequence since count recording. Each count can be reconciled only once. A fresh count is required after any intervening ledger change, including equal-timestamp events. Zero variance needs no event. Migration 002 preserves pre-version observations and gives them version zero; record fresh evidence rather than rewriting them to make them eligible.

## Tenancy and authentication state

**Real authentication and role-based authorization are now implemented** (overnight session,
2026-09-13); see `docs/AUTHORIZATION_MODEL.md` for the full trust-boundary description. Summary:
a signed httpOnly session cookie (HMAC-SHA256, `SESSION_SECRET`, no JWT/third-party dependency)
carries only `{userId, organizationId}`; `organizationId` is treated as a hint only. Every request
re-verifies an **active** membership row (`organization_memberships`, roles `owner`/`manager`/
`supervisor`/`field_worker`/`viewer`) fresh from the database before any read/write, via the
SECURITY DEFINER `resolve_active_membership()` function. `LivestockService` itself enforces the
three-capability matrix (`hierarchy.write`, `evidence.write`, `membership.manage`) as a second,
independent check, so a bug in the UI/action layer cannot alone grant unauthorized writes.

The unauthenticated local DEMO route has been removed. `resolveContext()` (`src/server/context.ts`)
is the one place routes and actions call: it requires a real session and a live, re-verified
membership, and redirects to `/login` (or `/organizations`) otherwise — there is no fallback for a
signed-out caller. `CREST_DEMO_MODE=true` still gates the embedded PGlite driver
(`configuredDatabase` in `src/server/database.ts`) and the internal `seedDemo()` fixture
(`src/server/seed.ts`, used by unit tests and the e2e/restart fixtures), but neither one is reachable
by a signed-out browser request any more. The narrow SECURITY DEFINER `resolve_demo_organization`
function and the `crest_app` role privileges described below are unchanged and still used by that
internal fixture path.

All six original domain tables plus the new `organization_memberships` table have ENABLE/FORCE RLS.
Policies compare ownership to transaction-local `crest.organization_id`, with matching WITH CHECK
rules. Missing context yields no rows. SET LOCAL role/context cannot leak into the next pooled
transaction. These are server-to-database defense-in-depth policies, **not Supabase
authenticated-user/JWT policies** — this remains a conventional server-mediated design, not a
Supabase Auth/JWT migration (see AUTHORIZATION_MODEL.md for why, and what that migration would
change). The database login can establish organization context; it must stay private to a trusted
server. Supabase anon/authenticated clients receive no grants from these migrations.

New evidence/hierarchy writes now carry a real `created_by_user_id` when made through an
authenticated session (nullable; internal callers such as the seed script leave it null, exactly as
before — pre-existing synthetic records remain honestly unattributed, never backfilled with an
invented actor).

Remaining identity work: email delivery for invites (today, an invitee must already have an
account before an owner/manager can add them — see AUTHORIZATION_MODEL.md), password reset,
login rate limiting/lockout, and a decision on whether to later adopt Supabase Auth.

## Tasks and field observations

Added 2026-09-13 (migration `004_tasks_and_field_observations.sql`); see
`docs/TASKS_AND_FIELD_OPERATIONS.md` for the full domain, transition rules and worker/manager
workflow. Summary: `tasks`, `field_observations` and an append-only `task_events` table sit
alongside the existing hierarchy tables, each carrying `organization_id` and enforced by the same
composite-FK-plus-RLS pattern (`ALTER TABLE ... FORCE ROW LEVEL SECURITY`, tenant-scoped policies).
`TaskService` (`src/server/tasks.ts`) is architected like `LivestockService` but adds one more
access rule on top of the role-capability matrix: a per-row check (`access()`) that a task must
either be assigned to the caller or the caller must hold `task.read_all`/`task.override` — see
`docs/AUTHORIZATION_MODEL.md`. `resolveTaskContext()` (`src/server/context.ts`) is the task
equivalent of `resolveContext()`, but has **no unauthenticated DEMO fallback**: task assignment,
completion and observation authorship all name a specific real user, so signed-out visitors and the
DEMO organization are redirected to sign in rather than getting an empty/synthetic task list.
Status transitions and scope/assignment validity (same-farm zone, same-zone pen, active
non-viewer assignee) are enforced in both the service layer and a database trigger
(`validate_task_change`), so a direct or forged write cannot bypass the lifecycle. New UI:
`/tasks` (filtered list, "My tasks" for field workers), `/tasks/new`, `/tasks/[id]` (detail,
actions, observations, activity timeline), all under a signed-in session only.

## Audited defect disposition

| Prototype issue | Foundation disposition |
| --- | --- |
| Conflicting population values | One ledger sum; historical count snapshot labeled separately |
| Physical count overwritten | Immutable append-only observations |
| Reset leaves invalid evidence | No reset UI; seed reruns never rebuild existing evidence |
| Negative inventory | Transactional validation and database enforcement |
| Synthetic evidence ambiguity | Organization DEMO flag, fixture sources, persistent UI banner; no real tenant resolver |
| Mobile sidebar consumes viewport | Responsive top navigation and one-column phone forms |
| Stale cycle denominators | Cycles not implemented; future calculations must use explicit time/versioned evidence |
| Invalid economic scope/cycle links | Economics not implemented; future schema must use tenant/hierarchy composite constraints |

## Test and delivery boundary

`tests/population.test.ts` tests domain rules. `tests/auth-domain.test.ts` tests the capability
matrix and auth schemas. `tests/database.test.ts` applies actual SQL and tests ledger/count
separation, reconciliation, immutable evidence, idempotency, hierarchy, RLS, concurrent removals
and database reopen persistence. `tests/auth-database.test.ts` applies actual SQL for signup,
login, membership verification, cross-tenant/forged-organization denial, revoked/suspended denial,
and role-capability enforcement. `tests/tasks-domain.test.ts` tests task transitions, overdue derivation and task/observation Zod
schemas; `tests/tasks-database.test.ts` applies actual SQL for task hierarchy/assignment/transition
validation, per-row task access, and field-observation scope/linkage/chronology. Set
`TEST_DATABASE_URL` to run the same integration suites against a disposable PostgreSQL server.
Playwright runs the complete DEMO workflow at 375, 768, 1440 and 1920px, a separate process restart
journey, two authenticated journeys (`tests/e2e/auth.spec.ts`: signup → hierarchy → evidence, and
cross-tenant/suspend/revoke), and one manager-assigns/worker-completes task journey
(`tests/e2e/tasks.spec.ts`) at 375px. Screenshots and failure traces are generated under ignored `test-results/`.

The GitHub Actions foundation installs locked dependencies, checks types/lint, runs embedded and PostgreSQL-server tests, migrates/seeds, provisions the least-privilege `crest_runtime` role and runs its adversarial test (`tests/runtime-role.test.ts`) against the real Postgres 16 service container, builds and runs Chromium journeys. Deployment, backup/restore, monitoring, error reporting, rate limiting, CSP hardening, pagination/export beyond the latest 50 evidence rows, and operator acceptance remain future work. See `docs/STAGING_SETUP.md`, `docs/DATABASE_PRODUCTION.md` and `docs/SPATIAL_ARCHITECTURE.md` for the hosted-PostgreSQL/Supabase/PostGIS path, and `docs/POSTGRESQL_STAGING_HANDOFF.md` for what has actually been verified against a hosted server versus what remains design-only.
