# Crest Livestock Domain Model

## Organization

A livestock operation / tenant. Owns multiple farms. Has a UUID, name, unique slug, structural `is_demo` flag and created/updated timestamps. DEMO is not a claim of identity or authorization.

## User

A verified authenticated actor (added 2026-09-13, migration `003_identity_and_membership.sql`).
Fields: UUID, unique lowercase email, scrypt password hash, created/updated timestamps. A user has
no organization by itself — see Organization Membership. Not tenant-scoped; not subject to RLS
(see `docs/AUTHORIZATION_MODEL.md` for why).

## Organization Membership

Links exactly one user to exactly one organization with a role and status. Fields: UUID,
organization ownership, user ownership, `role` (`owner` | `manager` | `supervisor` | `field_worker`
| `viewer`), `status` (`active` | `invited` | `suspended` | `revoked`), created/updated timestamps.
Unique per `(organization_id, user_id)`. Only `status='active'` grants any access; every request
re-verifies this from the database, never from a cached session value. See
`docs/AUTHORIZATION_MODEL.md` for the full capability matrix and trust boundary.

## Farm

A named operational site in one organization. Fields: UUID, organization ownership, name, organization-unique code, optional description, active/inactive status and timestamps. One organization may own many farms.

## Zone

A subdivision of exactly one farm. Fields: UUID, organization ownership, farm ID, name, farm-unique code, optional description and timestamps. House is deliberately not an extra entity in this first slice; the prototype's larger hierarchy remains a product reference pending operator validation.

## Pen

A physical livestock holding location in exactly one zone. Fields: UUID, organization ownership, zone ID, name, zone-unique code, optional positive capacity, required free-text species, active/inactive status and timestamps. Capacity is descriptive in this slice, not a hard inventory ceiling. A pen cannot accept evidence if it or its farm is inactive.

## Population Event

An immutable inventory movement in one pen. Fields: request/event UUID, database sequence, organization/pen ownership, type, signed integer quantity, occurred/recorded timestamps, source/reference, optional note, optional count reference, and optional `created_by_user_id`. Recorded time is assigned by the database. `created_by_user_id` is null for the DEMO path and for pre-authentication records; it is set to the verified session user for any write made through an authenticated organization. No actor is ever invented for a record that predates identity.

| Type | Quantity | Meaning |
| --- | --- | --- |
| opening_balance | Positive | Initial placement; at most once, and only as first event |
| acquisition | Positive | Livestock acquired |
| birth | Positive | New births |
| mortality | Negative | Deaths |
| sale | Negative | Livestock sold |
| slaughter | Negative | Livestock slaughtered |
| adjustment | Positive or negative | Explained manual correction; reason required |
| reconciliation | Positive or negative | Exact count variance; reason and immutable count link required |

An empty pen starts at zero; a zero opening record is unnecessary. All nonzero events use signed quantities directly, never a second direction conversion. Transfers are intentionally absent. A future transfer must atomically record linked out/in movements across two authorized pens with deterministic lock ordering; do not add unrelated transfer-in/out buttons.

Expected population is the sum of all events. Current and intermediate totals cannot be negative or exceed the integer population range. Ordinary events cannot predate the latest event or be future-dated. Same-time movements are ordered by sequence. Opening balance cannot appear after another event. Discovering an older mistake requires a current-time adjustment explaining the original error.

Request UUIDs prevent a retried evidence submission from creating duplicates. Reusing a UUID with different validated contents fails. A new UUID means a distinct assertion; this is not automatic deduplication of similar operator entries.

## Physical Count Observation

Independent evidence of what was counted. Fields: request/count UUID, organization/pen ownership, nonnegative integer observed count, observed/recorded timestamps, source/reference, note, `expected_at_recording`, `ledger_sequence_at_recording` and optional `created_by_user_id` (same attribution rule as Population Event).

The database computes expected-at-recording from events occurring at/before the observed time, using knowledge available when the count is recorded. Variance = observed minus that snapshot. The snapshot does not change when later ledger events arrive, and it is never used as a mutable inventory total. Every count is retained. Corrections to count evidence are new observations with a note referencing the superseded assertion; a dedicated supersession relationship is not implemented yet.

## Explicit reconciliation

Suppose the ledger is 100 and a physical count is 98. Saving the count leaves expected population at 100. Confirming reconciliation appends a -2 event linked to the count; expected then becomes 98. The count's original expected snapshot stays 100, preserving the original variance of -2.

Reconciliation is allowed only if:

1. The count and event belong to the same pen and organization.
2. The count is not earlier than the latest ledger event.
3. No ledger event has been appended since the count was recorded, including equal-time events.
4. Event quantity equals observed count minus current expected; event time equals observed time.
5. A nonempty reason is supplied and the count has not already been reconciled.

Otherwise, record fresh evidence. Never change a previous ledger quantity or physical count.

## Task

A unit of assignable farm work (added 2026-09-13, migration `004_tasks_and_field_observations.sql`).
Fields: UUID, organization ownership, `farm_id` (required), `zone_id`/`pen_id` (optional, but a pen
requires a zone), `title`, `instructions`, `task_type`, `priority`, `status`, `assigned_to_user_id`
(nullable), `created_by_user_id`, `completed_by_user_id` (nullable — set only on completion, and not
assumed equal to the assignee: a manager/supervisor may complete on a worker's behalf), `started_at`,
`completed_at`, `cancelled_at`, `cancellation_reason`, `due_at`, created/updated timestamps. See
`docs/TASKS_AND_FIELD_OPERATIONS.md` for the full model, transition rules and worker/manager workflow.

Task types: `inspection`, `feeding`, `water_check`, `health_check`, `sanitation`, `maintenance`,
`livestock_count`, `mortality_check`, `environmental_check`, `sensor_check`, `general`. Priorities:
`low`, `normal`, `high`, `urgent`. Statuses: `open`, `assigned`, `in_progress`, `blocked`,
`completed`, `cancelled`; transitions are constrained both in the service layer and by a database
trigger (`validate_task_change`) so a forged/direct write cannot silently skip the lifecycle.
Assignment is limited to an active, non-viewer member of the same organization — enforced by a
composite foreign key to `organization_memberships` and re-checked by the trigger on every
assignment change, not only at creation. "Overdue" is never stored; it is always derived from
`due_at < now()` and a non-terminal status (`isOverdue` in `src/domain/tasks.ts`, and the same
condition in the `overdue` list-view SQL).

## Field Observation

Independent, general-purpose field evidence — deliberately separate from `Physical Count
Observation` above, which remains the livestock-count-specific evidence type. Fields: UUID,
organization/farm ownership, optional `zone_id`/`pen_id`, optional `task_id`, `category`,
optional `severity`, `note`, `observed_at`, `recorded_at` (server-assigned), `created_by_user_id`
(required — only a verified session can write one). Categories: `livestock_health`,
`livestock_behaviour`, `mortality`, `feed`, `water`, `sanitation`, `environment`, `equipment`,
`infrastructure`, `sensor`, `safety`, `general`. Severities: `normal`, `concern`, `urgent`.

Observations are immutable after creation (no update/delete grant, and a trigger rejects both).
A correction is a new observation, optionally noting which earlier one it supersedes in its text;
a dedicated supersession relationship is deferred (documented, not built) — the same choice already
made for physical count corrections. When linked to a task, an observation's farm/zone/pen must
exactly match that task's scope (enforced by a trigger), so a task's observation history is always
a trustworthy account of what happened at that task's location.

## Task Event

An append-only, database-generated activity record for one task: `created`, `assigned`, `updated`,
`in_progress`, `blocked`, `completed`, `cancelled`. Written automatically by `TaskService` alongside
every task write inside the same transaction — never client-supplied — so a task's timeline cannot
be forged or have entries skipped. This is a deliberately small alternative to general event
sourcing: it exists only to make a task's history auditable in the UI, not to replay or rebuild
state from events.

## Cross-cutting invariants

- Composite foreign keys enforce organization and hierarchy consistency, independently of client input.
- All writes cross a Zod-validated service boundary and PostgreSQL constraints.
- Tenant RLS is fail-closed without server-established context; authentication/membership authorization remains a release blocker.
- Ordinary runtime grants cannot update, delete or truncate evidence. No reset workflow exists.
- Farm/zone/pen creation is persistent; ordinary editing/deactivation is not exposed yet.
- Event and count writes are serialized per pen; the read view uses a consistent database snapshot.
- All persisted timestamps are timezone-aware. The initial UI explicitly uses UTC; local timezone presentation is future work.
- Data provenance is explicit: DEMO organization, DEMO seed source, manual source/reference. Sources and notes are assertions, not verified identities.
- Histories display the latest 50 records. Totals still include **all** events. Pagination/export must be added before substantial operational history accumulates.
