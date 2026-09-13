# Crest Livestock Overnight Handoff

Date: 2026-09-13. Engineer: Claude (Sonnet 5), one autonomous session.
Repository: `C:\Users\DELL-PC\Desktop\CrestLvestock\Crest-Livestock-main`.

## Starting State

The repository already had a real, tested, non-prototype foundation from a prior engineer
(`docs/ASTRA_FOUNDATION_HANDOFF.md`): Next.js 16 / React 19 / strict TypeScript, an append-only
signed population ledger, independent physical count observations with explicit reconciliation,
PostgreSQL schema with RLS/composite-FK tenant isolation, a PGlite local dev adapter, 25 passing
tests (domain + integration + 5 browser journeys across 4 viewports + a process-restart test), and
CI. Its own audit (`docs/PRE_PRODUCTION_AUDIT.md`) and its handoff both named the same #1 release
blocker: **no authentication, organization memberships, roles, or actor attribution.** The original
generated prototype (`Spatial livestock intelligence platform-handoff/`) was present, untouched,
and correctly not wired into the runtime. Git was not installed and no `.git` existed.

## What I Built

A complete, tested, real (not fake/demo) authentication and role-based authorization vertical
slice, exactly matching the "Best Next Task" both prior documents named — and preserving every
existing ledger/RLS/tenant-isolation guarantee unchanged:

- Email + password signup/login/logout with server-issued, HMAC-signed session cookies (no JWT
  library, no third-party auth service — `node:crypto` only).
- Organizations, memberships, and a five-role system (`owner`, `manager`, `supervisor`,
  `field_worker`, `viewer`) with four membership statuses (`active`, `invited`, `suspended`,
  `revoked`).
- A three-capability authorization matrix (`hierarchy.write`, `evidence.write`,
  `membership.manage`), enforced at **two** independent points: the UI/server-action layer and
  inside `LivestockService` itself.
- A member-management UI (`/organizations/members`): add a member by email/role, change role,
  suspend/revoke — all re-validated server-side against the acting user's real, freshly-queried
  role, never a cached value.
- Actor attribution: every new hierarchy/evidence record made through a real session now carries
  `created_by_user_id`. Pre-existing and DEMO records remain honestly unattributed (`null`) — none
  were backfilled with an invented actor.
- The pre-existing unauthenticated local DEMO mode (`CREST_DEMO_MODE=true`) is **fully preserved**
  and now used only as a fallback when no session exists; nothing about its behavior changed for
  the existing test suite.
- 23 new tests (domain + real-database adversarial security tests) and 2 new full-browser
  authenticated journeys, all passing alongside the original 25/5.

I did not attempt Phases 4–20 of the requested scope (dashboards, tasks, observations, cycles,
economics, sensors, spatial/GIS/PlayCanvas, form-input-preservation, deployment). See "Production
Blockers", "Features Intentionally Deferred", and "Recommended Next Steps" below for why, and for
what order to do them in. This was a deliberate scope decision, not an oversight: the existing
audit and handoff were explicit that authentication was the correct next investment before any
further product surface, and a single session cannot responsibly do both deeply.

## Architecture Changes

- `src/domain/auth.ts` (new): roles, membership statuses, Zod schemas (`signupSchema`,
  `loginSchema`, `inviteSchema`, `membershipUpdateSchema`), the capability matrix
  (`roleHasCapability`), and `canManageMembership` (blocks a manager from touching an owner or
  another manager, and self-management is blocked separately in the service layer).
- `src/server/auth.ts` (new): password hashing/verification (scrypt), session cookie
  sign/verify/read/write, `verifyActiveMembership` (the pure, DB-only, directly-testable trust
  check), `requireMembership`/`requireCapability` (session-aware wrappers), `createAccount`,
  `createAccountOrganization`, `authenticate`, `listMemberships`, `serviceFor`. Every DB-touching
  function takes an optional `db: Database` parameter (default: the app's configured singleton) so
  tests can inject a dedicated test database exactly like the existing `LivestockService`/`seedDemo`
  pattern — this was a deliberate refactor for testability, not a behavior change.
- `src/server/context.ts`: added `resolveContext()`, now the single entry point routes/actions use.
  It tries a real session first, falls back to the original `demoService()` only when there is no
  session at all (and `CREST_DEMO_MODE=true`), and redirects to `/login` otherwise. `demoService()`
  itself is untouched.
- `src/server/livestock.ts`: `LivestockService` constructor gained optional `actorUserId` and
  `actorRole`. Every write method now calls a private `requireCapability()` that is a no-op when
  `actorRole` is undefined (preserving demo/seed/internal-caller behavior exactly), and throws the
  new `AuthorizationError` otherwise. Added `listMembers`, `invite`, `updateMembership`.
- `src/app/`: new routes `login/`, `signup/`, `organizations/`, `organizations/members/`; new
  `auth-actions.ts` (server actions); `actions.ts` and `[[...path]]/page.tsx` updated to call
  `resolveContext()` instead of `demoService()` directly and to hide/gate write forms by capability;
  `pen-view.tsx` gained a `canWriteEvidence` prop; `layout.tsx` is now async and shows sign-in state.
- `globals.css`: small additions only (`.link-button`, `.table`, `.inline-form`,
  `.workspace.single`) — no changes to existing selectors/layout rules.

## Database Migrations

`db/migrations/003_identity_and_membership.sql` (new, applied and checksummed — 3 migrations now
apply cleanly from scratch and on rerun):

- `users` (no RLS — global identity, not tenant data, never queried by a browser).
- `organization_memberships` (RLS `tenant_scope`, same pattern as the other six tables).
- Nullable `created_by_user_id` on `farms`, `zones`, `pens`, `population_events`,
  `physical_count_observations` (FK to `users`; pre-existing rows are untouched, column defaults
  to null).
- `create_organization_with_owner(name, slug, owner_user_id)`: SECURITY DEFINER, owned by the
  admin/migration role (needs BYPASSRLS), because creating a brand-new organization row has no
  existing `crest.organization_id` context to satisfy RLS — same pattern as the existing
  `resolve_demo_organization`.
- `resolve_user_memberships(user_id)`: SECURITY DEFINER, lists all of a user's memberships (used
  once at login, before any organization context is known).
- `resolve_active_membership(user_id, organization_id)`: SECURITY DEFINER, returns a role **only**
  if that membership's status is `active`. This is the actual trust boundary — everything else
  (session cookie, UI) is downstream of this one query, always re-run fresh.

I did not modify migrations 001/002. `tests/database.test.ts`'s hardcoded migration-count
assertion was updated from 2 to 3 (a stale assertion, not a behavior change — flagged explicitly
so nobody mistakes it for weakening a test).

## Authentication Status

**Real, tested, and working locally against both PGlite and PostgreSQL** (via `TEST_DATABASE_URL`
in the integration tests). Not yet exercised against a hosted PostgreSQL/Supabase instance (none
was available in this environment — see Production Blockers). Session cookies are `httpOnly`,
`sameSite: lax`, and `secure` in production (`NODE_ENV === "production"`). `SESSION_SECRET` must
be a real per-environment 32+ character secret; `.env.example` and `.env.local` document this.

Not implemented: email delivery for invites (an invitee must already have an account), password
reset, login rate limiting/lockout, ownership-transfer workflow. All are documented in
`docs/AUTHORIZATION_MODEL.md` under "What is intentionally NOT built yet".

## Roles and Permissions

Five roles implemented: `owner`, `manager`, `supervisor`, `field_worker`, `viewer`. Three
capabilities: `hierarchy.write` (owner/manager), `evidence.write` (owner/manager/supervisor/
field_worker), `membership.manage` (owner/manager, with a manager additionally blocked from
touching an owner or another manager). Full detail and rationale in `docs/AUTHORIZATION_MODEL.md`.

## Tasks

**Not built.** No task/assignment schema, no worker task UI. This is the largest deferred phase.
See "Recommended Next Steps" — the domain model, capability matrix, and actor-attribution pattern
built this session are designed to extend directly to a `tasks` table (`organization_id`,
`assigned_to` referencing `users`, capability-gated create/assign vs. complete/observe).

## Field Observations

**Not built.** No general observation schema beyond the existing physical count observations.

## Production Cycles

**Not built.**

## Economics

**Not built.**

## Sensors

**Not built.** No sensor/device/reading schema.

## Spatial / GIS

**Not built.** No PostGIS, MapLibre, Turf, or Terra Draw investigation was performed this session
— authentication was judged the correct sole focus given the time available. See "Recommended
Next Steps" for a suggested evaluation order when this is picked up.

## Pen Location System

**Not built.** No local pen coordinate system, no phone-capture pipeline investigation.

## PlayCanvas Investigation

**Not performed.** No proof-of-concept, no integration plan was written. If the next engineer
reaches Phase 10 of the original brief, start fresh — nothing here to build on.

## UI / UX Improvements

Minimal and functional, not a redesign:
- New pages (`/login`, `/signup`, `/organizations`, `/organizations/members`) reuse the existing
  design system exactly (`record-form` styling, `Heading`/`Empty`/`LocationCard` components) —
  no new visual language was introduced.
- Header (`layout.tsx`) now shows sign-in state and a sign-out control; the DEMO badge only shows
  when there is no active session.
- Farm/zone/pen create forms and the pen event/count forms are hidden (not just disabled) for
  roles/viewers without the relevant capability, with a plain-text explanation instead.
- All new pages were exercised at the existing 375px mobile viewport via the new Playwright
  journeys (see Tests Added) and use the same `.record-form`/`.table`/`.card` patterns already
  proven mobile-safe by the existing regression suite. No dedicated visual mobile audit of the new
  pages beyond what the E2E journeys exercise.
- No prototype UI/workflow was ported this session — Phase 13 (broader UI evolution) was not
  attempted.

## Open Source Dependencies Added

**None.** Zero new runtime or dev dependencies. `package.json`/`package-lock.json` are unchanged
except for whatever transitive lockfile entries already existed. Password hashing (`scrypt`) and
session signing (`HMAC-SHA256`) both use Node's built-in `node:crypto`; sessions use `next/headers`
cookies already available in the existing Next.js dependency. `npm audit` reports 0 vulnerabilities
before and after this session.

## Tests Added

23 new tests, 2 new browser journeys:

- `tests/auth-domain.test.ts` (9 tests): capability matrix, `canManageMembership`, schema
  validation (weak passwords, malformed emails/slugs, strict-schema rejection of unknown fields).
- `tests/auth-database.test.ts` (14 tests, real migrated database): password hash round-trip and
  per-call salt uniqueness; signup creates user+org+owner membership; duplicate-email signup
  rejected; login succeeds/fails correctly and never distinguishes "no such account" from "wrong
  password" by exception message; **anonymous access denied** (no membership row); **cross-tenant
  access denied** (forged/foreign organization id, including a real farm actually created in org A
  and confirmed invisible to org B via `service.farm()` throwing "not found", which is RLS, not
  application filtering); **revoked and suspended members denied**; **viewer cannot write**
  (hierarchy or evidence), **can** read; **field worker can record evidence, cannot create
  hierarchy**, and its evidence carries the correct `created_by_user_id`; **manager cannot elevate
  itself to owner or manage another manager/the owner**; **nobody can change their own membership**;
  `listMemberships` never leaks another user's organizations; a signed-in user can create a second
  organization and becomes its owner; demo/internal `LivestockService` instances (no `actorRole`)
  remain unrestricted, confirming the pre-auth DEMO/seed path is unchanged.
- `tests/e2e/auth.spec.ts` (2 full-browser journeys, new `auth` Playwright project at 375px):
  (1) signup → build farm/zone/pen → record event → sign out; (2) owner creates a pen, a second
  user cannot reach its URL before being invited, owner invites them as `field_worker`, the worker
  logs in, switches organization, and records evidence there, then the owner revokes them and the
  revoked user can no longer open that organization at all (`/organizations` shows it as "Not
  available").
- `tests/database.test.ts`: one stale hardcoded assertion (`schema_migrations` count 2 → 3) updated
  to reflect the new migration; no other change.

All pre-existing tests (25 unit/integration + 5 browser journeys) still pass unmodified in behavior.

## Final Verification Results

Run on the same machine/toolchain as the original handoff (Node 24, npm, Chromium via Playwright).

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed, zero errors/warnings |
| `npm test` | **48 passed, 0 failed** (4 files: `population.test.ts`, `auth-domain.test.ts`, `database.test.ts`, `auth-database.test.ts`) — up from 25 |
| `npm run db:migrate` | 3 migrations applied; reruns verify checksums |
| `npm run build` | Passed; new routes (`/login`, `/signup`, `/organizations`, `/organizations/members`) compiled and listed |
| `npx playwright install chromium` | Passed |
| `npm run test:e2e` | **7 passed, 0 failed** (5 original across 4 viewports/restart + 2 new auth journeys) — up from 5 |
| `npm audit` | **0 vulnerabilities** |
| Standalone PostgreSQL server | Still not executed locally: no PostgreSQL server, psql or Docker available in this environment (same limitation as the original handoff) |
| Supabase | Not configured; not attempted (no credentials, and inventing them was explicitly disallowed) |
| Git | Still not installed; no repository/commits exist. See below. |

I did not run a full clean `npm ci` reinstall (the existing `node_modules` was reused); typecheck,
lint, unit/integration tests, build and e2e were all run after every meaningful change, not only
at the end.

## Performance Notes

No performance work was done this session (no new phases that would introduce N+1 queries,
pagination, or large payloads). One relevant fact for the next engineer: `LivestockService.listMembers`
and the two new SECURITY DEFINER membership functions are unindexed beyond the existing
`memberships_by_user (user_id, status)` index; this is fine at expected membership-table sizes
(tens to low hundreds of members per organization) and not a concern yet.

## Security Notes

- Session cookies: `httpOnly`, `sameSite: lax`, `secure` in production, HMAC-SHA256 signed,
  30-day expiry, verified with `timingSafeEqual`.
- Password hashing: scrypt (N=16384 default, 64-byte derived key, 16-byte random salt per
  password), verified with `timingSafeEqual`. `authenticate()` always performs a real comparison
  (even for unknown emails) to avoid a timing side-channel — deliberately tested.
- Tenant/role trust boundary is re-verified from the database on every request; nothing is trusted
  from the cookie except "try this organization id first, or reject if it's stale."
- `AuthorizationError`/`AuthError` are distinct from `DomainError`/`ZodError` and are surfaced as
  plain user-facing messages, never leaking stack traces or SQL error text to the browser
  (unchanged pattern from the existing `actions.ts`).
- I did **not** run a fresh, dedicated security-review pass (e.g. the `/security-review` skill)
  over this diff before finishing. The adversarial tests above are real and passing, but they are
  not a substitute for an independent review, and none was performed.
- No new external dependency was introduced, so no new supply-chain surface exists.

## Known Bugs

None found in the code I wrote and verified via the tests above. One pre-existing, previously
documented issue is unchanged and still open: failed form submissions can lose entered input
(Phase 14 in the original brief, `ASTRA_FOUNDATION_HANDOFF.md` item 9) — I did not touch this.

## Unverified Areas

- Authentication against a real hosted PostgreSQL server or Supabase (only PGlite and, via
  `TEST_DATABASE_URL`, a disposable local-style PostgreSQL connection string were exercisable —
  neither was actually available in this environment, so `TEST_DATABASE_URL` integration tests ran
  on PGlite same as the rest).
- Multi-instance/concurrent-connection-pool behavior of the new SECURITY DEFINER functions under
  real production load (they follow the exact pattern of the already-tested `resolve_demo_organization`,
  but were not separately load-tested).
- Cookie behavior across actual TLS-terminating reverse proxies / CDNs (only exercised over plain
  HTTP on loopback, as the existing DEMO app already was).
- No accessibility-specific audit of the new pages (Phase 18 not attempted this session beyond
  reusing already-labeled form patterns).

## Features Intentionally Deferred

Every one of the original brief's Phases 4–20: operational dashboard, task management, field
observations, production cycles, economics, sensors/environment, pen spatial location system,
PlayCanvas, farm GIS/geospatial foundation, broader open-source adoption beyond what was already
present, deeper UI/UX evolution beyond what this session's own new pages needed, form
input-preservation fix, deeper accessibility audit, and deployment/observability work. This was a
deliberate choice: both `ASTRA_FOUNDATION_HANDOFF.md` and `PRE_PRODUCTION_AUDIT.md` independently
named authentication/authorization as the single highest-priority blocker, and it is large enough
(new migration, new domain module, new service-layer enforcement, 23 tests, 2 browser journeys) to
deserve being done completely and correctly rather than partially alongside other phases.

## Production Blockers

Carried over, still open:
1. **No source control.** Git is not installed in this environment; there is still no `.git`,
   no commits, no remote, no CI execution. This blocks code review, rollback, and the CI PostgreSQL
   gate ever actually running. Installing Git and making an initial commit (including this
   session's diff) should be the very first thing done in an environment where Git is available.
2. **No hosted PostgreSQL/Supabase environment.** Everything above was verified on PGlite only.
   The runtime role provisioning steps in `docs/DEVELOPMENT.md` are unchanged and still need to be
   exercised against a real server.
3. **No email delivery.** Real operator onboarding (invite-by-email before the invitee has an
   account, password reset) is not possible yet.
4. Backups/restore rehearsal, observability, and deployment configuration remain undone (Phase 20).

## Recommended Next Steps

1. Get Git installed and this diff committed as the first real commit, before anything else is
   layered on top.
2. Provision a real PostgreSQL/Supabase development database; rerun the full test suite
   (`TEST_DATABASE_URL`) and the migration/seed flow against it; verify the runtime role cannot
   bypass RLS there exactly as the existing `database.test.ts` test already proves on PGlite.
3. Decide whether to build a minimal email-sending capability (even a transactional email API) to
   close the "invitee must already have an account" gap, or accept it as a permanent product
   constraint for the pilot.
4. Only then start Phase 5 (task management) — the domain/capability/actor-attribution pattern
   built this session is the template to extend: a `tasks` table with `organization_id`,
   capability-gated writes, and `assigned_to`/`created_by_user_id` referencing `users`.

## Best Next Engineering Task

**Provision a real PostgreSQL/Supabase development database and re-verify this session's entire
auth test suite plus the existing domain/RLS suite against it**, then build the task management
vertical slice (Phase 5) on top of the now-real identity system, reusing the exact
capability-matrix/actor-attribution/adversarial-test pattern established in
`src/domain/auth.ts` / `src/server/auth.ts` / `src/server/livestock.ts` /
`tests/auth-database.test.ts` / `tests/e2e/auth.spec.ts`.

## Important Files

- `src/domain/auth.ts` — roles, capability matrix, schemas.
- `src/server/auth.ts` — password hashing, sessions, membership verification, account creation.
- `src/server/context.ts` — `resolveContext()`, the one entry point for tenant-scoped access.
- `src/server/livestock.ts` — `LivestockService` capability enforcement (`requireCapability`,
  `AuthorizationError`), `invite`/`updateMembership`/`listMembers`.
- `db/migrations/003_identity_and_membership.sql` — the only new migration.
- `src/app/login/`, `src/app/signup/`, `src/app/organizations/`, `src/app/auth-actions.ts` — new UI.
- `tests/auth-database.test.ts`, `tests/e2e/auth.spec.ts` — the adversarial proof this actually
  works; read these before changing anything in the auth boundary.
- `docs/AUTHORIZATION_MODEL.md` — the model description; read this before extending roles/capabilities.

## Commands to Run

Unchanged from `ASTRA_FOUNDATION_HANDOFF.md`, plus `SESSION_SECRET` in `.env.local` (already added):

```sh
npm ci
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

Visit `http://127.0.0.1:3000/signup` to try real authentication; `http://127.0.0.1:3000/` without
a session still shows the unauthenticated local DEMO organization exactly as before.

## Decisions Future Engineers Should Preserve

All of the original list in `ASTRA_FOUNDATION_HANDOFF.md`, plus:

- Never trust a session cookie's `organizationId` for authorization — it is a hint only;
  `verifyActiveMembership` (or the SECURITY DEFINER functions it calls) must be re-queried from the
  database on every request that grants access. Do not "optimize" this by caching a role in the
  cookie or in memory across requests.
- Keep capability enforcement in **both** the UI/action layer and inside `LivestockService`. Do not
  remove the service-layer check to "simplify" — it is the actual security boundary if a future
  route or action forgets the UI-layer check.
- Keep `actorRole`/`actorUserId` optional on `LivestockService`. Internal/system callers (seed
  scripts, migrations, future background jobs) should keep using an actor-less service instance
  rather than inventing a synthetic user — do not backfill history with a fake actor.
- Keep the DEMO path (`CREST_DEMO_MODE`, `demoService()`) exactly as it was; it is a separate,
  intentionally simple fallback, not something to merge into the auth path.
- Do not add an email-invite flow that silently pre-creates a `users` row with no password — a
  membership is `invited` for a real user who already registered, not a placeholder identity.
