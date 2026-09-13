# Crest Livestock Tasks and Field Operations Handoff

Date: 2026-09-13. Engineer: Claude (Sonnet 5), one session, continuing after
`docs/ASTRA_FOUNDATION_HANDOFF.md` (auth/authorization) and `docs/SONNET_OVERNIGHT_HANDOFF.md`.

## Starting State

On starting this session, the repository already had the domain schema, service layer, and
database migration for tasks and field observations sitting on disk, unfinished: `src/domain/tasks.ts`,
`src/server/tasks.ts`, and `db/migrations/004_tasks_and_field_observations.sql` existed and were
well-formed (capability matrix additions already in `src/domain/auth.ts`), but there was **no UI, no
server actions, no tests, and no documentation** for any of it — `src/app` had no `tasks/` directory
at all. It is not clear whether this was partial work from an interrupted prior run of this same
brief or something else; either way, I read it carefully, verified it against the brief and the
existing security model, and built on top of it rather than rewriting it. I did not change its
domain rules or SQL beyond one addition (`TaskService.summary()` for the dashboard, described
below).

## What I Implemented

- Server actions (`src/app/task-actions.ts`): create, update, assign, transition (start/block/
  resume/complete/cancel), and observe — each returns `{ error, values }` so a failed submission
  never loses what the operator typed (see "Form Experience" below).
- `resolveTaskContext()` (`src/server/context.ts`) — the task-domain equivalent of `resolveContext()`,
  with no unauthenticated DEMO fallback (see "Authorization Changes").
- Worker/manager UI under `src/app/tasks/`: `/tasks` (filtered list), `/tasks/new` (create form with
  cascading farm→zone→pen selects), `/tasks/[id]` (detail: location, instructions, status, actions,
  reassignment, edit, observations, activity timeline).
- A small live dashboard panel on the home page (`/`) for roles with `task.read_all`: open/due-today/
  overdue counts and the five most recent field observations.
- `TaskService.summary()` (`src/server/tasks.ts`) — the one addition to the pre-existing service, for
  the dashboard panel above.
- CSS additions to `globals.css` for task cards, status/priority badges, filters, and transition
  forms, mobile-first and reusing the existing design tokens/patterns (no new visual language).
- 36 new tests (`tests/tasks-domain.test.ts`, `tests/tasks-database.test.ts`) and one new full-browser
  journey (`tests/e2e/tasks.spec.ts`) at 375px.
- Updated `docs/ARCHITECTURE.md`, `docs/DOMAIN_MODEL.md`, `docs/AUTHORIZATION_MODEL.md`; new
  `docs/TASKS_AND_FIELD_OPERATIONS.md`.

## Database Migration

`db/migrations/004_tasks_and_field_observations.sql` — already present at session start (see
"Starting State"); I verified it, did not modify it, and confirmed it applies cleanly from scratch
and reruns idempotently (checksum-verified) both via `npm run db:migrate` against the local `.data/crest`
PGlite database and inside the Vitest integration suites (`embeddedDatabase()`/`postgresDatabase()`).
I did not touch migrations 001–003. `tests/database.test.ts`'s hardcoded migration-count assertion
was updated 3 → 4 (a stale assertion, exactly the same kind of one-line fix the previous session made
for 2 → 3 — not a behavior change).

Adds: `tasks`, `field_observations`, `task_events`; composite unique keys on `zones`/`pens`
(`(organization_id, farm_id, id)` / `(organization_id, zone_id, id)`) so the new tables can enforce
same-farm-zone and same-zone-pen scoping via composite foreign keys instead of application-only
checks; `validate_task_change()` and `validate_field_observation()` triggers; RLS
(`ENABLE`+`FORCE ROW LEVEL SECURITY`, `tenant_scope` policies) on all three new tables, matching the
existing six-table pattern exactly.

## Task Domain

See `docs/TASKS_AND_FIELD_OPERATIONS.md` for the full writeup. Summary: `tasks` carries
`organization_id`, `farm_id` (required), `zone_id`/`pen_id` (optional, pen requires zone), `title`,
`instructions`, `task_type` (11 values), `priority` (`low`/`normal`/`high`/`urgent`), `status`,
`assigned_to_user_id`, `created_by_user_id`, `completed_by_user_id`, `started_at`/`completed_at`/
`cancelled_at`/`cancellation_reason`, `due_at`. Scope validity (zone belongs to farm, pen belongs to
zone) and assignee validity (active, non-viewer, same organization) are enforced in the service layer
*and* by composite FKs *and* by the `validate_task_change` trigger — three independent layers, not
one.

## Status Transition Rules

`open → assigned → in_progress → {blocked ⇄ in_progress} → completed`, `cancelled` reachable from any
non-terminal state with a required reason. Encoded twice (service-layer `canTransition` map +
database trigger) so a bypassed service call or a forged direct write still cannot skip the
lifecycle. Explicitly rejected: `completed → in_progress`, `cancelled → completed`,
`completed → cancelled`, `open`/`blocked` jumping straight to `completed`, reassigning an
`in_progress` task without blocking it first. Tested in both `tests/tasks-domain.test.ts` (pure
function) and `tests/tasks-database.test.ts` (actual SQL, actual trigger).

## Assignment Rules

Unassigned or an active, non-viewer member of the same organization only — re-checked by a trigger on
every assignment change (not only creation), so suspending a member after they were assigned cannot
leave a stale assignment in place unnoticed. Viewers cannot be assigned (documented decision: they are
read-only by design). Owners can be assigned (useful for small operations where the owner also does
field work).

## Observation Domain

`field_observations` is deliberately **separate** from the pre-existing `physical_count_observations`
— I did not merge them, per the brief's explicit instruction. Categories, optional severity, a
required note, `observed_at` (cannot be future), server-assigned `recorded_at`, required
`created_by_user_id`. Immutable after creation (no UPDATE/DELETE grant; a trigger also rejects both).
Corrections are new observations; a formal supersession relationship is deferred, matching the
existing documented choice for physical counts. When linked to a task, an observation's farm/zone/pen
must exactly match the task's scope (trigger-enforced), and chronological order across multiple
observations on one task is preserved and tested.

## Authorization Changes

Extended the existing three-capability matrix (`src/domain/auth.ts`) with seven task/observation
capabilities: `task.create`, `task.assign`, `task.update`, `task.perform`, `task.override`,
`task.read_all`, `observation.write`. Assigned per role exactly as the brief's suggested matrix
described (owner/manager/supervisor: full task permissions; field_worker: perform/observe own tasks
only; viewer: read-only via `task.read_all`, no writes). This was already correctly implemented in
`src/domain/auth.ts` at session start (see "Starting State"); I verified it against the brief and
against `tests/tasks-database.test.ts` rather than changing it.

One more access rule sits on top of the capability matrix, specific to tasks:
`TaskService.access()` requires a caller to either be the task's assignee or hold
`task.read_all`/`task.override` for that specific row — a capability says "can this role ever do
this," this says "is this task this actor's business." Documented in
`docs/AUTHORIZATION_MODEL.md`'s new "Tasks: a second, per-row access rule" section.

`resolveTaskContext()` has **no DEMO fallback**, unlike `resolveContext()`: task assignment,
completion and observation authorship all name a specific real user, so there is no honest way to
serve tasks to an unauthenticated DEMO visitor. Signed-out visitors and the DEMO organization are
redirected to `/login`/`/organizations`.

## Actor Attribution

Every task carries `created_by_user_id` (required, never null — `TaskService` only accepts a real
verified `userId`, unlike `LivestockService` which tolerates an actor-less internal caller). Every
observation carries `created_by_user_id` (required). Completion additionally records
`completed_by_user_id`, which is **not assumed equal to the assignee** — a manager/supervisor with
`task.override` can start/block/complete a worker's task on their behalf, and the row correctly
records who actually did it. Tested explicitly (`tests-database.test.ts`: "a manager can override and
complete a task not assigned to them").

## Worker Experience

`/tasks` for a field worker is titled "My tasks" and is pre-filtered to their own assignments
(`task.read_all` absent). `/tasks/[id]` shows location, instructions, priority, due time, and exactly
one primary full-width action button for the task's current state (Start/Report blocker/Complete),
plus an observation form once the task is in progress or blocked. A worker cannot see the reassignment
or edit-details forms (capability-gated out of the render). Verified at 375px in
`tests/e2e/tasks.spec.ts`.

## Manager Experience

`/tasks` for a manager/supervisor/owner is titled "Tasks", unfiltered by default (view=`active`),
with status/priority/farm/assignee filters. `/tasks/new` creates a task with cascading farm→zone→pen
selects and an assignee picker. `/tasks/[id]` additionally shows reassignment and edit-details panels
(hidden once terminal) and can override start/block/complete on a worker's behalf.

## Mobile Verification

Full manager→worker journey run and passing at 375×812 in `tests/e2e/tasks.spec.ts`, using the same
`fitsViewport` no-horizontal-overflow check as the existing population/auth journeys. One real
mobile bug was found and fixed during this: the task detail page's "Assigned to"/"Due" metric values
reused the pen-metric `.metric>strong` styling (42px monospace, sized for short numbers like "105"),
which overflowed the viewport for a full email address at 375px. Fixed with a new `.metric-value`
class (20px, `overflow-wrap:anywhere`) used specifically for text (as opposed to numeric) metric
values. Existing 768/1440/1920px and restart regression journeys still pass unmodified.

## Tests Added

- `tests/tasks-domain.test.ts` (16 tests): status transition matrix (valid forward transitions,
  rejected terminal-state escapes, rejected skips, cancellation from any non-terminal state), overdue
  derivation, task/update/transition/observation Zod schema validation including strict-schema
  rejection and pen-without-zone rejection.
- `tests/tasks-database.test.ts` (20 tests, real migrated database): task creation and hierarchy scope
  validation (cross-farm zone rejected, cross-zone pen rejected), assignment rules (valid, foreign-org
  rejected, suspended/revoked rejected, viewer rejected), status transitions against real triggers,
  block/cancel reason requirement, overdue list-view derivation, and an authorization block covering:
  viewer cannot create, field worker cannot create/assign, supervisor can create/assign, a worker can
  act on their own task but gets `AuthorizationError` (not a distinguishable message) touching
  another worker's task, a worker can observe their own assigned task, a manager can override and
  complete another's task with correct `completed_by_user_id`, and a task in one organization is
  completely invisible (not merely unwritable) to another (RLS, verified as `DomainError` "not
  found," not silently empty) — plus a field-observations block: scope-mismatch-with-task rejection,
  cross-tenant task-linkage rejection, and chronological-order preservation across three observations.
- `tests/e2e/tasks.spec.ts` (1 journey, new `tasks` Playwright project at 375px): worker signs up
  first (must already have an account to be invited); manager signs up, builds farm/zone/pen, invites
  the worker, creates and assigns a task; worker signs in, switches organization, opens the task,
  starts it, records an observation, completes it, refreshes (both survive); manager signs back in
  and sees the completed task, the worker's name as `completed_by_user_id`, and the observation.
- `tests/database.test.ts`: one stale hardcoded migration-count assertion updated 3 → 4 (see
  "Database Migration" above).

All pre-existing tests (48 unit/integration + 7 browser journeys, from the prior session) still pass
unmodified in behavior.

## Final Test Counts

| Command | Before this session | After this session |
| --- | --- | --- |
| `npm test` | 48 passed | **84 passed, 0 failed** (6 files) |
| `npm run test:e2e` | 7 passed | **8 passed, 0 failed** |

## Security Findings

No fresh dedicated `/security-review` skill pass was run (same limitation the prior session noted for
its own diff), but I did walk the new surface deliberately for the categories the brief named:

- **IDOR / forged task or assignee IDs**: every task/observation service call re-verifies the
  caller's active membership fresh from the database (`TaskService.scoped()`) and every task lookup
  is RLS-scoped to the caller's own organization; a forged cross-tenant task id resolves to
  `DomainError` "not found," not data leakage. Tested explicitly. A forged same-tenant task id
  belonging to another worker resolves to `AuthorizationError` via the per-row `access()` check, also
  tested.
- **Cross-tenant scope**: tested at both the service layer (`tests/tasks-database.test.ts`) and the
  browser layer indirectly (the existing `auth.spec.ts` cross-tenant pattern; a dedicated
  browser-level cross-tenant task test was not added — see Known Issues).
- **Unauthorized completion**: a field worker cannot complete another worker's task
  (`AuthorizationError`, tested); a manager's override-completion correctly attributes
  `completed_by_user_id` to the manager, not the assignee (tested).
- **Hidden form manipulation**: `ObservationForm`'s hidden farm/zone/pen fields are trusted only as a
  UI convenience — the server independently re-validates that an observation's scope matches its
  linked task's actual scope (trigger + service check), so tampering with the hidden fields via
  devtools is rejected server-side, not merely hidden client-side. Tested.
- **Role escalation / server-action misuse**: every server action in `task-actions.ts` re-derives
  the caller's membership/role via `resolveTaskContext()` on every call; none accept a role or
  organization id as form input.
- **Unsafe input rendering**: all new UI renders user content through ordinary JSX text
  interpolation (auto-escaped); no `dangerouslySetInnerHTML` was introduced.
- **Minor, accepted finding (not fixed)**: `DomainError`/`AuthorizationError` messages differ
  ("not found" vs. "not assigned to you"), so a same-organization member who directly POSTs to a
  server action with a task id they can't see (bypassing the UI, which never offers such an id) could
  learn "a task with this id exists in my organization" one bit earlier than "it doesn't exist at
  all." This mirrors the existing app's established pattern of returning `DomainError.message`
  verbatim to the browser (`auth-actions.ts`, `actions.ts`) and requires an attacker who is already an
  authenticated member of the same organization; I judged unifying the messages (and losing the
  worker-facing "not assigned to you" clarity) not worth doing without a product decision. Flagging
  for the next engineer rather than silently deciding it.

## Known Issues

- No dedicated browser-level cross-tenant *task* test (analogous to `auth.spec.ts`'s pen-URL test) —
  the service-layer test (`tests-database.test.ts`) already proves RLS denies it; a browser-level
  repeat was judged lower priority than the manager→worker completion journey given session time.
- `RecordForm` (farm/zone/pen/event/count) still does not preserve input on a failed submission — the
  new task/observation forms fix this pattern, but back-porting it to `RecordForm` was left for a
  following session (see `docs/TASKS_AND_FIELD_OPERATIONS.md`'s "What is intentionally deferred").
- `npm ci` could not be verified clean in this environment: a Windows file lock (`EPERM` on
  `@next/swc-win32-x64-msvc`'s native binary, likely held by an antivirus scan or a leftover process)
  interrupted it mid-run and left `node_modules/.bin` deleted; `npm install` (not `ci`) repaired it
  cleanly (0 vulnerabilities, all suites re-verified green afterward). The lockfile itself was not
  modified. The next engineer attempting `npm ci` on Windows should expect this is possible and know
  `npm install` is the safe recovery, not a lockfile problem.
- Hosted PostgreSQL/Supabase verification remains outstanding, exactly as both prior handoffs noted —
  everything in this session was verified against PGlite only (same environment limitation, not a new
  one).

## Deferred Work

Recurring/templated tasks, in-task checklists, photo/file attachments on observations, a formal
observation-supersession relationship, and task/observation pagination beyond `LIMIT 30`/`LIMIT 51`
were all deliberately left out of this vertical slice — see `docs/TASKS_AND_FIELD_OPERATIONS.md`'s
"What is intentionally deferred" for the reasoning on each. Production cycles, economics, sensors,
GIS/PlayCanvas and email delivery remain untouched, per the brief.

## Important Files

- `src/domain/tasks.ts` — task/observation types, transition rules, Zod schemas (pre-existing at
  session start, verified not modified).
- `src/server/tasks.ts` — `TaskService`: capability + per-row access enforcement, scope/assignee
  validation, the transition/observe/assign/create/update/list/detail methods, and the new
  `summary()` method for the dashboard.
- `src/server/context.ts` — `resolveTaskContext()` (new this session).
- `src/app/task-actions.ts` — server actions (new this session), with the `{error, values}`
  form-preservation pattern.
- `src/app/tasks/` — all new UI: `page.tsx` (list), `new/` (create), `[id]/` (detail + subforms).
- `db/migrations/004_tasks_and_field_observations.sql` — schema, triggers, RLS (pre-existing,
  verified).
- `tests/tasks-domain.test.ts`, `tests/tasks-database.test.ts`, `tests/e2e/tasks.spec.ts` — the
  adversarial/behavioral proof this works; read these before changing anything in the task
  authorization boundary.
- `docs/TASKS_AND_FIELD_OPERATIONS.md` — the full model description; read this before extending task
  types, statuses, or the assignment/observation rules.

## Commands

Unchanged from `docs/DEVELOPMENT.md`:

```sh
npm install    # npm ci had a transient Windows file-lock issue this session; npm install recovers cleanly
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

Visit `/tasks` while signed in (not the unauthenticated DEMO organization — tasks require a real
account). `/tasks/new` requires `task.create` (owner/manager/supervisor).

## Best Next Engineering Task

**Provision a real PostgreSQL/Supabase development database and re-verify the entire test suite
(auth + population + tasks) against it**, exactly as both prior handoffs recommended and neither
this nor any prior session was able to do (no hosted instance was available in this environment).
Once that is verified, the two next-highest-value product tasks are: (1) back-port the
`{error, values}` failed-submission-preservation pattern from the new task/observation forms to the
older `RecordForm` (farm/zone/pen/event/count), and (2) add a dedicated browser-level cross-tenant
task test to close the gap noted in "Known Issues."

## Decisions Future Engineers Should Preserve

All of the decisions listed in `docs/ASTRA_FOUNDATION_HANDOFF.md` and
`docs/SONNET_OVERNIGHT_HANDOFF.md`, plus:

- Keep `field_observations` and `physical_count_observations` as separate domains. Do not merge
  them — a livestock count and a free-form field note are different kinds of evidence with different
  correction semantics.
- Keep the per-row `TaskService.access()` check in addition to the role-capability matrix. A
  capability answers "can this role ever," `access()` answers "is this specific task this actor's
  business" — removing it would let any operational role read/act on every task in the organization
  regardless of assignment.
- Keep task/observation immutability (no UPDATE/DELETE grant on `field_observations`/`task_events`)
  and status-transition enforcement in **both** the service layer and the database trigger. Do not
  remove the trigger to "simplify" — it is what actually stops a bypassed service call or a future
  direct SQL script from producing an invalid task state.
- Keep `resolveTaskContext()` without a DEMO fallback. Do not add one — task assignment/completion/
  observation authorship require a real, individually-attributable user, and the DEMO path has no
  such thing.
- Keep `completed_by_user_id` independent from `assigned_to_user_id`. Do not assume they're always
  equal, and do not remove the override capability that lets a manager complete on a worker's behalf
  — this was an explicit product decision in the brief, not an oversight to "fix."
