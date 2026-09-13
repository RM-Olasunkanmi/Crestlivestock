# Crest Livestock Tasks and Field Operations

Added 2026-09-13. This is the first operational-workflow slice on top of the identity/authorization
foundation in `docs/AUTHORIZATION_MODEL.md`: a manager or supervisor assigns farm work, a field
worker performs it on their phone and records what they observed, and both sides see a durable,
attributed record of what happened.

## Task model

Table `tasks` (migration `db/migrations/004_tasks_and_field_observations.sql`). Fields: `id`,
`organization_id`, `farm_id` (required), `zone_id`/`pen_id` (optional; a pen requires a zone —
`penId` without `zoneId` is rejected by both the Zod schema and a CHECK constraint), `title`,
`instructions`, `task_type`, `priority`, `status`, `assigned_to_user_id` (nullable),
`created_by_user_id`, `completed_by_user_id` (nullable), `started_at`, `completed_at`,
`cancelled_at`, `cancellation_reason`, `due_at`, `created_at`, `updated_at`.

**Task types:** `inspection`, `feeding`, `water_check`, `health_check`, `sanitation`,
`maintenance`, `livestock_count`, `mortality_check`, `environmental_check`, `sensor_check`,
`general` (`src/domain/tasks.ts:taskTypes`). Adding a new type is a one-line change to that array
plus the matching database CHECK constraint in a new migration — the UI (`<select>` options) reads
from the same array, so nothing else hardcodes the list.

**Priority:** `low`, `normal`, `high`, `urgent`. Deliberately not a numeric score — see the original
brief's explicit instruction against arbitrary 1–100 priority scoring.

## Status lifecycle

`open → assigned → in_progress → {blocked ⇄ in_progress} → completed`, with `cancelled` reachable
from any non-terminal state. Encoded twice, redundantly on purpose (defense in depth, matching the
existing capability-enforcement pattern):

1. `src/domain/tasks.ts` (`transitions` map, `canTransition`) — the source of truth the UI/service
   layer consult.
2. `validate_task_change()`, a BEFORE INSERT OR UPDATE trigger on `tasks` — the actual database
   enforcement, so a bug in the service layer or a direct/forged SQL write still cannot skip the
   lifecycle.

```text
        assign             start            complete
open ─────────────► assigned ────────► in_progress ────────► completed
  │                    │                  │      ▲
  │                    │ (reassign)       block│  │resume
  │                    ▼                  ▼      │
  └──────────────► cancelled ◄───────── blocked ──┘
        (from any non-terminal state, reason required)
```

Explicitly **not** allowed (both layers reject these): `completed → in_progress`,
`cancelled → completed`, `completed → cancelled`, jumping `open`/`blocked` straight to `completed`,
and reassigning a task that is already `in_progress` (block it first). A note/reason is required to
block or cancel (`transitionSchema` refinement); starting or completing does not require one, but
the field is always available for context.

`TaskService.assign()` is the only path into/out of `open`/`assigned` (not `transition()` —
`transition()` explicitly rejects those two as targets), because assignment and lifecycle
progression are different actions: assigning doesn't imply the assignee has looked at the task yet,
and reassigning a `blocked` task must keep it blocked, not silently resume it.

## Assignment rules

A task may be unassigned (`open`) or assigned to an **active, non-viewer** member of the same
organization. Enforced three times: `assignmentSchema`/`TaskService.assignee()` (service layer,
before the write), a composite foreign key to `organization_memberships` (schema layer), and the
`validate_task_change` trigger (re-checked on every assignment change, not only at creation — so a
member suspended *after* being assigned cannot be silently left assigned by an update to some other
field).

Viewers are deliberately excluded: they are read-only by design (see AUTHORIZATION_MODEL.md), not
operational actors. Owners are assignable — an owner can also be the one doing field work in a
small operation. Only `task.assign` roles (owner, manager, supervisor) may set or change an
assignee; a field worker creating nothing and assigning nothing is a permission gap by design, not
an oversight.

## Permissions

See the capability table in `docs/AUTHORIZATION_MODEL.md`. In summary:

| Role | create | assign | update/cancel | perform (start/block/complete) | override another's task | read all tasks | observe |
| --- | --- | --- | --- | --- | --- | --- | --- |
| owner | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| manager | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| supervisor | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| field_worker | – | – | – | ✓ (own task only) | – | – (own tasks only) | ✓ (on own task) |
| viewer | – | – | – | – | – | ✓ (read-only) | – |

A capability answers "can this role ever do this kind of thing"; `TaskService.access()` answers the
second question, "is *this* task this actor's business" — a field worker who holds `task.perform`
still cannot start, block, complete or observe a task assigned to a different worker, and gets the
same `AuthorizationError` whether the task exists and belongs to someone else, or doesn't exist at
all (see AUTHORIZATION_MODEL.md's "second, per-row access rule" section — this is deliberate, not an
inconsistency to fix).

## Field observations

Table `field_observations`. A field observation is **not** the same thing as a
`physical_count_observation` (the existing livestock-count evidence type) — they are kept as
separate tables/domains on purpose. A field observation is free-form evidence about what a worker
saw: `category` (`livestock_health`, `livestock_behaviour`, `mortality`, `feed`, `water`,
`sanitation`, `environment`, `equipment`, `infrastructure`, `sensor`, `safety`, `general`),
optional `severity` (`normal`, `concern`, `urgent`), a required `note`, `observed_at` (cannot be in
the future), server-assigned `recorded_at`, and `created_by_user_id`.

Observations are **immutable after creation** — no UPDATE/DELETE grant, and a trigger rejects both,
matching the same append-only pattern already used for population events and physical counts. A
correction is a new observation; a dedicated supersession relationship (an observation formally
replacing an earlier one) is deferred, not built, exactly as already documented for physical count
corrections in `docs/DOMAIN_MODEL.md`.

An observation may optionally link to a `task_id`. When it does, its farm/zone/pen must exactly
match that task's scope (enforced by `validate_field_observation()`), so a task's observation
history — shown in chronological order on `/tasks/[id]` — is always a trustworthy, non-forgeable
account of what happened at that task's specific location. Multiple observations per task are
expected and normal (e.g. "temperature high" → "fan 3 not running" → "cleared after maintenance").

## Task activity history

A small, append-only `task_events` table records `created`, `assigned`, `updated`, `in_progress`,
`blocked`, `completed`, `cancelled` — written automatically by `TaskService` inside the same
transaction as the task write it describes, never accepted as client input. This was chosen over
full event sourcing (rebuilding task state by replaying events) as the simpler, sufficient option
for this slice: task state lives in the `tasks` row itself; `task_events` exists purely to make that
row's history visible and auditable in the UI (`/tasks/[id]`'s "Activity" section).

## Worker experience

`/tasks` (field worker view, titled "My tasks") shows only tasks assigned to that worker, filterable
by view (`active`, `open`, `in_progress`, `overdue`, `completed`, `all`), status and priority. Each
task card leads to `/tasks/[id]`, which shows the location hierarchy, instructions, priority, due
time, and the single primary action for the task's current state — **Start task**, **Add
observation** (once in progress or blocked), **Report blocker**, or **Complete task** — as
full-width buttons on narrow screens (see Mobile section below). A worker cannot edit task details,
reassign, or cancel — those require `task.update`/`task.assign`.

## Manager/supervisor experience

`/tasks` (titled "Tasks") shows every task in the organization, with filters for status, assignee,
farm and priority in addition to the worker's view filter. `/tasks/new` creates a task: farm
(required) → zone (optional, cascades from farm) → pen (optional, cascades from zone) → task type →
priority → instructions → due time → assignee. `/tasks/[id]` additionally shows a reassignment
control and an edit-details form (hidden once the task is terminal), plus an override path to
start/block/complete a task on a worker's behalf — with `completed_by_user_id` correctly recording
the manager, not the original assignee, when that happens.

## Overdue

Never stored. `isOverdue(task)` (`src/domain/tasks.ts`) is `due_at < now() && status not in
(completed, cancelled)`, and the `overdue` list view applies the identical condition in SQL
(`WHERE due_at < clock_timestamp() AND status NOT IN ('completed','cancelled')`). A completed task
past its original due time is not "overdue" — overdue describes open work, not history.

## Forms and failed-submission behavior

Every task/observation form (`src/app/task-actions.ts` and the client form components under
`src/app/tasks/`) returns `{ error, values }` from its server action; the client component always
re-renders text/textarea/select `defaultValue`s from the last-submitted `values`, so a validation
failure, a stale scope reference, or a since-revoked assignee never clears what the operator typed —
they see the error message and can fix just the one problem field. This is the pattern the original
`RecordForm` (farm/zone/pen/event/count) did not have; extending it there was judged out of scope
for this slice to avoid touching a working, already-tested form path, and is called out as
`docs/PRE_PRODUCTION_AUDIT.md`-style deferred work below.

## Dashboard connection

The home page (`/`) shows a small "Field operations" panel — open task count, due-today count,
overdue count, and the five most recent field observations — computed live from the database
(`TaskService.summary()`), visible only to roles with `task.read_all` (owner/manager/supervisor/
viewer). A field worker's home page does not show it: they already have a scoped `/tasks` view, and
organization-wide counts/observation text are not information a field-worker-level role is otherwise
entitled to see beyond their own assignments.

## What is intentionally deferred

- **Observation/task list pagination beyond `LIMIT 30`/`LIMIT 51`.** Adequate at expected task
  volumes for a pilot; matches the existing "latest 50 rows" pattern for ledger/count evidence.
- **A dedicated observation-supersession relationship.** Corrections are new observations for now
  (see above) — same deferred-but-documented choice as physical counts.
- **Recurring/templated tasks, checklists within a task, and photo/file attachments on
  observations.** None of these were in the brief's minimum vertical slice; adding them now would
  have expanded the schema and UI significantly without operator validation first.
- **Preserving failed input on the pre-existing farm/zone/pen/event/count forms
  (`RecordForm`).** The new task/observation forms fix this; back-porting to `RecordForm` was left
  for a following session to avoid touching an already-tested, working path in the same session that
  introduced the new pattern.
