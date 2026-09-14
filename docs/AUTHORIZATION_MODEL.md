# Crest Livestock Authorization Model

Added 2026-09-13 (overnight session). This is the first real identity/authorization layer; it
replaces the previous release blocker "no authentication, memberships or roles" for the auth path
while leaving the unauthenticated local DEMO path exactly as it was.

## Identity

`users` (migration `003_identity_and_membership.sql`): `id`, unique lowercase `email`,
`password_hash` (scrypt, self-describing `scrypt$saltHex$hashHex` string, 16 random bytes of salt,
64-byte derived key, `node:crypto` `scrypt` — no new dependency). No RLS: it holds no tenant data,
only global identity, and only the trusted server ever queries it.

## Membership

`organization_memberships`: `(organization_id, user_id)` unique, `role`, `status`, RLS-scoped like
every other domain table (`tenant_scope` policy against `crest.organization_id`).

Roles: `owner`, `manager`, `supervisor`, `field_worker`, `viewer` (`src/domain/auth.ts`).
Statuses: `active`, `invited`, `suspended`, `revoked`. Only `active` grants access; `invited` exists
in the schema for a future email-invite flow (not built yet — see below) but is not currently
issued by any code path.

## Capabilities

Named capabilities, checked against a role via `roleHasCapability` — not a general permission
engine:

| Capability | Roles |
| --- | --- |
| `hierarchy.write` (create farm/zone/pen) | owner, manager |
| `evidence.write` (record population events/counts) | owner, manager, supervisor, field_worker |
| `membership.manage` (invite/change role/suspend/revoke) | owner, manager |
| `task.create` (create a task) | owner, manager, supervisor |
| `task.assign` (set/change a task's assignee) | owner, manager, supervisor |
| `task.update` (edit task details, cancel a task) | owner, manager, supervisor |
| `task.perform` (start/block/resume/complete a task) | owner, manager, supervisor, field_worker |
| `task.override` (perform/complete a task not assigned to you) | owner, manager, supervisor |
| `task.read_all` (list/view every task in the organization, not only your own) | owner, manager, supervisor, viewer |
| `observation.write` (record a field observation) | owner, manager, supervisor, field_worker |

`canManageMembership(actingRole, targetRole)` additionally prevents a manager from managing an
owner or another manager (only an owner can), and no one can change their own membership row
(`LivestockService.updateMembership` rejects it explicitly) — this stops a lone compromised manager
account from elevating itself.

See `docs/TASKS_AND_FIELD_OPERATIONS.md` for how these compose into the worker vs. manager
experience, why a field worker has `task.perform` but not `task.create`/`task.assign`, and why a
viewer has `task.read_all` (read-only visibility) but no write capability at all.

## Trust boundary: how a request becomes an authorized database write

```text
Browser request -> signed httpOnly session cookie (HMAC-SHA256, SESSION_SECRET)
 -> currentUser() decodes {userId, organizationId} — organizationId is only ever a HINT
 -> verifyActiveMembership(db, userId, organizationId) — re-queries organization_memberships
    fresh, in a transaction, via SECURITY DEFINER resolve_active_membership(); returns a role
    ONLY if status='active'. No role is ever taken from the cookie.
 -> LivestockService(db, organizationId, actorUserId, role)
 -> every write method calls requireCapability() BEFORE touching Zod/SQL
 -> SQL still runs through crest_app + RLS + composite FKs, unchanged from the pre-auth foundation
```

Two independent enforcement points exist on purpose (defense in depth):
1. UI/action layer (`src/app/actions.ts`, `src/app/auth-actions.ts`) checks capability before
   calling the service, so users get a friendly in-form error.
2. `LivestockService` itself (`src/server/livestock.ts`) re-checks the same capability against
   `actorRole` and throws `AuthorizationError` if missing. A caller that never sets `actorRole`
   (the DEMO path, the seed script, direct test usage) is unrestricted — this exactly preserves
   pre-authentication behavior for those callers, it does not create a bypass for real users,
   since `serviceFor()` (the only constructor real requests use) always sets `actorRole`.

A forged/stale organization id in a session cookie cannot grant access: `verifyActiveMembership`
is queried fresh from the database on every `requireMembership`/`resolveContext` call, and RLS
still fails closed on any table read/write outside the current `crest.organization_id`.

### DB-level role/capability backstop on population-ledger writes (migration 021)

Until migration 021, the two enforcement points above were both application-layer: RLS enforced
*tenant* and *farm* scope on `population_events`/`physical_count_observations`, but nothing at the
database layer independently re-checked the inserting session's *role*, unlike marketplace order
mutation, listing changes, and mortality-link verification, which all already had a DB-level
mirror of their role/state rules (`docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md` High Finding H1).

Migration 021 (`db/migrations/021_population_ledger_capability_backstop.sql`) adds a third,
independent enforcement point: a `SECURITY DEFINER` function `crest_can_write_evidence(org uuid)`,
used as an additional `RESTRICTIVE` policy on `INSERT` for both tables, mirroring the existing
`crest_can_access_farm` pattern from `016_farm_product_profile_and_access.sql`. It looks up the
inserting session's role fresh from `organization_memberships` using only `crest.user_id` (a
session variable the server sets, never a client-supplied role claim) and requires the role to be
one of `owner`/`manager`/`supervisor`/`field_worker` — exactly the `evidence.write` capability's
role set in `src/domain/auth.ts`, so the DB layer and the TS capability matrix cannot drift apart
silently. When `crest.user_id` is unset (the DEMO/seed path, which never claims an authenticated
user and is not reachable by any user-facing request), the policy is permissive, exactly matching
`LivestockService`'s own DEMO-path behavior described above — this migration closes a gap for
authenticated callers, it does not add a new restriction to the unauthenticated DEMO path.

This means population-ledger writes are now enforced identically at all three points a real
request or a bypass attempt could reach: UI-layer check, `LivestockService.requireCapability`, and
this RLS policy — a raw SQL statement issued as `crest_app` with a forged or missing role claim can
no longer write ledger evidence it shouldn't be able to, even if it never touches
`LivestockService` at all. Adversarial tests for all of this live in
`tests/population-ledger-security.test.ts` (10 cases: role matrix, cross-tenant, cross-farm,
forged-role, raw-SQL bypass, and append-only immutability) and were run against both the local
PGlite engine and real hosted Supabase Postgres — see
`docs/POST_AUDIT_CORRECTIONS_HANDOFF.md`.

## What is intentionally NOT built yet

- **Email delivery / invite links.** "Add member" (`/organizations/members`) requires the invitee
  to already have an account (they sign up first, then an owner/manager adds them by email). The
  `invited` status exists in the schema for when an email flow is added, but nothing sets it today.
- **Password reset.** No flow exists. An operator who forgets their password has no self-service
  recovery yet.
- **Ownership transfer / multiple owners policy.** An owner can promote other members but there is
  no explicit "transfer sole ownership" workflow; multiple owners are allowed.
- **Supabase Auth / JWT-based RLS.** This implementation is a conventional server-issued session
  cookie plus server-mediated `crest_app` role, matching the existing PostgreSQL RLS foundation.
  It does not use Supabase's authenticated-user JWT policies. Migrating to Supabase Auth later is
  possible but would replace the session/cookie layer, not the membership/role schema.
- **Rate limiting / lockout on login attempts.** `authenticate()` always performs a real scrypt
  comparison (including for unknown emails) to avoid a timing side-channel between "no such
  account" and "wrong password", but there is no brute-force lockout or rate limiting.

## Tasks: a second, per-row access rule on top of capabilities

Capabilities answer "can this role do this kind of thing at all"; tasks add one more question per
row: "is this specific task any of this actor's business." `TaskService.access()`
(`src/server/tasks.ts`) enforces it: a caller may read or act on a task if they hold `task.read_all`
/ `task.override` (managers, supervisors, owners, and — for reads only — viewers), **or** if the
task is assigned to them. A field worker who is not the assignee gets the same "not found"-shaped
`AuthorizationError` as a stranger would — the task list (`TaskService.list`) already filters what a
field worker can see to their own tasks, so this is defense in depth against a guessed/leaked task
URL, not the primary access control. `TaskService` re-verifies the caller's active membership fresh
from the database on every call (`scoped()`), exactly like `verifyActiveMembership` does for the
rest of the app — a task action never trusts a role or organization id from anywhere but that fresh
lookup.

## Adversarial tests

`tests/auth-database.test.ts` and `tests/e2e/auth.spec.ts` cover: anonymous access denial, revoked
member denial, suspended member denial, cross-tenant membership denial (forged/foreign organization
id), forged pen URL denial (RLS + `not found`, verified in the browser, not just the service layer),
viewer cannot write, field worker can write evidence but not hierarchy, manager cannot manage an
owner or another manager, nobody can change their own membership, and demo/internal service
instances remain unrestricted (regression guard for pre-auth behavior).

`tests/tasks-database.test.ts` and `tests/e2e/tasks.spec.ts` cover the task/observation surface:
viewer cannot create a task, field worker cannot create or assign one, supervisor can create and
assign, a worker can start/complete their own assigned task but gets `AuthorizationError` (not a
readable error revealing the task exists) touching another worker's task, a manager can override
and complete a task assigned to someone else, a task in one organization is completely invisible
(not just unwritable) to another, assignment is rejected for a foreign-organization user, a
suspended/revoked member, and a viewer, and an observation's scope/task linkage is validated against
forged cross-tenant task ids.
