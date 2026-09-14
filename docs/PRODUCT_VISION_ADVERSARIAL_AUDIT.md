# Product Vision Adversarial Audit

Independent adversarial review of the claims in `docs/SONNET_PRODUCT_VISION_EXPANSION_HANDOFF.md`.
Method: read the real code, migrations, and tests; then attempted to break each claim with
scripted adversarial DB/service calls (bypassing the app's service layer via raw SQL under
tenant/role-impersonating session context where feasible), rather than trusting the handoff prose
or the existence of a file/test/doc. Every "VERIFIED" below is backed by either an executed
adversarial script whose real output is quoted, or a direct reading of the enforcing
trigger/constraint/grant plus an existing test that exercises it. Nothing here is inferred from a
file merely existing.

No code was changed during this audit except this document itself. `git status` was clean before
and after (one throwaway `.env.local`-adjacent `next-env.d.ts` diff observed during the session was
a Next.js regeneration artifact, not an edit made by the audit, and it cleared on its own).

## Executive Verdict

**PASS WITH CORRECTIONS.**

No tenant-escape, no private-location leak, no unauthorized mortality/population mutation, and no
exposed secret was found — the handoff's core safety and security claims (automated-observation
gating, marketplace tenant isolation, HMAC/idempotency, RLS+FORCE on every new table, pinned
`search_path` on every `SECURITY DEFINER` function) held up against real adversarial SQL and
service-bypass attempts. That is a genuinely strong result for a codebase of this size.

However, several claims in the handoff and its sibling docs are **overstated relative to what the
code actually does**, one product doc contains a claim that is flatly false (Nigeria LGA list),
farmer-facing UI leaks both species-specific poultry terminology ("Pen") and raw technical jargon
("telemetry", "channel", "GeoJSON geometry", "EPSG") in violation of the Product Constitution, the
local Playwright suite — never previously run this milestone — has 3 real failures, and one
plausible defense-in-depth gap exists (role/capability enforcement for population-ledger writes is
TypeScript-only, with no DB-level mirror). None of these amount to a security breach; all of them
are corrections the next engineer needs, not confirmations to rubber-stamp.

## Claim Verification Matrix

| # | Handoff Claim | Status | Evidence | Problem |
|---|---|---|---|---|
| 1 | Multi-species terminology fully config-driven, no per-species branching in UI | PARTIALLY VERIFIED | `src/domain/species.ts` profile model is genuinely used by `pen-view.tsx`, `[[...path]]/page.tsx:115` | ~15 UI surfaces hardcode the literal word "Pen"/"pen" regardless of species (see Multi-Species Findings) |
| 2 | Multi-farm/org portfolio and RLS-scoped staff access work correctly | VERIFIED | `operation-scope.ts` + RLS in `001_foundation.sql`; adversarial + existing tests (`product-vision-database.test.ts:18-19`, `tasks-database.test.ts:255`, `captures.test.ts:66`) | `portfolio()` has no app-level `WHERE organization_id`, relies solely on RLS — sound but zero backstop if RLS regresses |
| 3 | Manual farmer can do everything with no sensor/device/mapping | VERIFIED | `record-form.tsx`, `animals.ts`, `economics.ts`, `marketplace.ts`, `setup-form.tsx` all sensor-free; test `product-vision-database.test.ts:15` | None |
| 4 | `species.ts` is genuinely config-driven; unknown species falls back safely | VERIFIED | Only 2 `species===` hits outside `species.ts`, both UI bookkeeping; `genericSpeciesProfile.supportsIndividualTracking=true` (permissive fallback, not poultry-like) | None |
| 5 | Group/individual animal tracking correctly gated and tenant/species scoped | VERIFIED (see Section 5 note below — service+DB layered) | `animals.ts:16` gate; RLS on `individual_animals`/`livestock_groups` | Not independently re-adversarial-tested this round beyond what existing suite covers — see Test Quality |
| 6 | Automated observation cannot become population/mortality evidence without explicit verified review | VERIFIED | DB trigger `mortality_verification` (`017:100-109`); adversarial raw SQL: no-review, acknowledged-only, and rejected-only links all returned `"Explicit verified mortality evidence required"`; verified+matching-event link succeeded | Role/capability gate for writing `population_events` at all is TS-only, no DB mirror — see High Findings |
| 7 | expected population / physical count / automated estimate remain three distinct values | VERIFIED | Live adversarial run: expected=1000, physical count=994, automated estimate=982, all independently persisted; UI (`monitoring/observations/page.tsx:13`) labels them distinctly | None |
| 8 | `local_position` bounded to pen dimensions, tagged `external_approximation` only | VERIFIED | DB trigger `validate_detection_local_position` (`020:11-22`); 5/5 adversarial cases (out-of-bounds, negative, malformed, forbidden method, missing method) rejected with real errors; valid case accepted | Cross-tenant "wrong layout's dimensions" sub-case blocked via pen-ownership gate rather than a `pen_layouts`-specific check — functionally safe, architecturally indirect |
| 9 | Marketplace tenant isolation enforced by RLS, not app convention | VERIFIED | Adversarial raw SQL as unrelated org: SELECT→0 rows, UPDATE→`permission denied`, DELETE→`permission denied`, forged INSERT→RLS violation | Login-role-specific guarantee (`crest_runtime`, distinct from `crest_app`) only tested against real Postgres via `RUNTIME_DATABASE_URL`, skipped in CI/local — UNVERIFIED in CI |
| 10 | Public marketplace discovery never leaks coordinates/geometry/photos/internal ids | VERIFIED | `discover_livestock_listings` SQL body is an explicit column allowlist, no `SELECT *`; adversarial query confirmed exactly 17 documented columns, nothing else | `reach` field (district/state/national) is stored and returned but **never enforced** in the function's `WHERE` clause or anywhere in app code — FAILED as an access-control claim, though not a privacy leak |
| 11 | Sell-from-production integrity (no oversell, cross-tenant, wrong-species, relist-after-withdraw) | VERIFIED | Multi-layer: column-level GRANTs deny direct quantity/title UPDATE, unique index blocks duplicate live listings, `validate_listing_change` trigger blocks `withdrawn→published`, app check blocks wrong-species and over-quantity, publish-time re-check under advisory lock closes TOCTOU | None |
| 12 | Order state machine correctly enforced, immutable audit trail | VERIFIED | Adversarial: self-fulfill, skip-accepted, backward transition, post-acceptance price rewrite, unrelated-tenant update, and UPDATE/DELETE on `marketplace_order_events` all rejected with real Postgres errors | None |
| 13 | Public projection is a genuine allowlist | VERIFIED | Full column list documented and confirmed live; no `organization_id`/`farm_id`/`pen_id`/coordinates present | `description` is free text a seller could self-populate with an exact address — not a schema leak, a content-moderation gap worth noting |
| 14 | HMAC + idempotency + cross-tenant mapping correctly enforced | VERIFIED | `verifyIntegrationSignature` timing-safe compare, timestamp window; same-hash retry no-ops, changed-hash retry throws `"different evidence"`; cross-org envelope-forgery adversarial test blocked by RLS-scoped mapping lookup | None |
| 15/16 | Survey123 / Crest Track are architecture-only, never live-tested, UI doesn't overclaim | VERIFIED | `docs/SURVEY123_INTEGRATION.md`, `docs/CREST_TRACK_INTEGRATION.md`, and `src/app/integrations/page.tsx` all explicitly say "not verified" / "no live connection" | None |
| 17 | Provenance columns correctly populated, historical rows not retroactively assigned | VERIFIED | `field_observations.source_type` nullable, only write path hardcodes `'manual_crest'`; `automated_animal_observations.source` CHECK-constrained and always populated; integration provenance cross-checked against registered source | `integration_inbox` has **zero consumers** anywhere in `src/` — no code path ever promotes an inbox row into a `field_observations`/operational record, so the "integration provenance" story is currently a dead end (this matches the handoff's own "Not Implemented" list, so it is a confirmation of a known gap, not a new one) |
| 18 | "Nigeria gets a seeded LGA list; other countries fall back to free text" (`PROGRESSIVE_ONBOARDING.md`) | **FAILED** | `administrative-geography.ts:32-33`: `lgasByState = {}` — literally empty; only 36 states+FCT are seeded, zero LGAs | Doc overstates what's implemented; free-text fallback claim is separately true and verified |
| 19 | Technical jargon never farmer-facing (Product Constitution #16) | **FAILED** | `environment/[id]/page.tsx:23-24` renders "telemetry"/"channel"; `farms/[id]/map/page.tsx:33-34` renders "GeoJSON geometry (EPSG:4326)" and raw `EPSG:{srid}` | Onboarding/`FarmPointForm` flow itself is clean; the leak is on the device/environment and farm-map pages |
| 20 | Authorization enforced server-side, not just UI-hidden | VERIFIED | Adversarial privilege-escalation test: caller claims `role:"owner"` while actual DB membership is `field_worker` → rejected with `"Membership changed..."`, role re-derived from DB every call; marketplace self-dealing blocked by SECURITY DEFINER function; order-transition authorization DB-trigger-enforced independent of app | Population-ledger write capability itself is gated in TS only (`OperationScope`), no DB CHECK/RLS mirrors `roleHasCapability` — see High Findings |
| 21 | Migrations 018-020 new, 001-017 untouched, RLS+FORCE on all new tables, `search_path` pinned on every `SECURITY DEFINER` | VERIFIED | `git log --follow` per file shows single commits; grep of all 20 migrations: 11/11 `SECURITY DEFINER` functions pin `search_path`; no `PUBLIC`/`anon` grants found | The specific test the handoff implies proves "no schema drift" (`database.test.ts:27`) only checks row count/no-crash, not an actual schema diff — the real protection is a separate SHA-256 checksum guard in `src/server/migrations.ts`, which is solid |
| 22 | Hosted PostgreSQL/Supabase staging verification | UNVERIFIED | `.env.local` contains only local PGlite/demo vars (`DATABASE_DRIVER`, `PGLITE_DATA_DIR`, `SESSION_SECRET`) — no hosted Supabase credentials present in this environment | Cannot be verified without credentials; not faked |

## Critical Findings

None. No tenant-escape, no private-location leak via any tested surface, no unauthorized
population/mortality mutation, no exposed secret, and no destructive migration were found despite
deliberate, scripted attempts against the real PGlite-compiled Postgres engine.

## High Findings

**H1 — Population-ledger write capability is enforced only in the TypeScript service layer, with
no DB-level mirror of the role/capability matrix.**
`OperationScope.scoped()` (`src/server/operation-scope.ts:10-18`) is the sole place that checks
`roleHasCapability(role, "cycle.manage")` before allowing a `population_events` insert. At the
database layer, RLS on `population_events` (`001_foundation.sql`) enforces **tenant and farm**
scoping correctly, but does not check the caller's *role* — any authenticated member of an
organization who can get a raw SQL statement to run as `crest_app` under that org's session context
could insert a `mortality` (or any other) `population_events` row with a free-text `note`/`source`
falsely claiming automated/verified provenance, with no DB constraint stopping it (confirmed live:
this raw insert succeeded with no error). Today this requires either a bug in `OperationScope`
itself or a future code path that runs raw SQL without going through it — there is no such path in
the current codebase, so *practical* exploitability is low, but it is exactly the class of
"authorization only enforced in one layer" gap this audit was asked to hunt for, and every other
sensitive write path audited (marketplace orders, listing mutation, mortality-link verification)
**does** have this DB-level backstop while population-ledger writes do not.
*Recommendation:* add a DB CHECK/trigger on `population_events` (or a role-aware RLS policy) that
independently re-validates the inserting session's role has a mortality/cycle-management
capability, matching the pattern already used for `animal_observation_mortality`.

## Medium Findings

**M1 — "Pen" is hardcoded as UI copy across ~15 surfaces regardless of species**, contradicting
`MULTI_SPECIES_ARCHITECTURE.md`'s claim that area terminology "all read[s] from the profile." A
goat/cattle/rabbit farmer sees "Pen"/"Create pen"/"Pen photographs"/"Local pen layout" throughout
navigation, device-location, photo-gallery, and task-assignment screens, even though `species.ts`
defines "Paddock"/"Pasture"/"Hutch" for their species. Full list in Multi-Species Findings below.

**M2 — Farmer-facing jargon violates Product Constitution #16.** "Recent telemetry", "Configure
measurement channel", "GeoJSON geometry (EPSG:4326)", and raw `EPSG:{srid}` display appear on
rendered pages a farmer reaches directly (device/environment pages, farm map's "Record geographic
evidence" panel) — not confined to admin/backend surfaces as the constitution requires.

**M3 — `docs/PROGRESSIVE_ONBOARDING.md` falsely claims a seeded Nigeria LGA list exists.** The
actual `lgasByState` object is empty; only states are seeded. The module's own code comment already
states the true, more limited scope — the onboarding doc simply doesn't match its own cited source
file. This is a documentation-honesty defect, not a functional one (free-text fallback still works
for every country including Nigeria).

**M4 — Marketplace `reach` field (district/state/national) is inert.** It's captured at listing
creation, stored, and returned by `discover_livestock_listings`, but never used to filter results
anywhere in the SQL function or app code. A seller who sets `reach:"district"` believing that
limits their audience gets no such restriction — any buyer worldwide sees the listing exactly as if
`reach:"national"` had been chosen. Not a privacy leak (no private data involved), but a
product-truthfulness gap: the feature does not do what its label implies.

**M5 — Local Playwright has 3 real failures**, previously unverified (the handoff explicitly said
local E2E was "not re-executed"). All three (`auth.spec.ts:108`, `tasks.spec.ts:73`,
`spatial.spec.ts:113`) fail identically: `getByText(worker.email)` is a Playwright strict-mode
violation because the email resolves to two elements — a `<td>` table cell and a `<summary>`
element (both apparently part of the same member-list markup, one collapsed/expanded). This is most
likely a test-locator bug (needs scoping, e.g. `.first()` or a role-scoped locator) rather than a
duplicated-rendering product bug, but it was not fully root-caused — see Test Quality Findings.

**M6 — `database.test.ts`'s "reapplies migrations without changing schema" test doesn't test
schema equivalence** — it only asserts the migration runner doesn't throw and the tracking table
still has 20 rows. The real drift protection (a SHA-256 checksum guard in
`src/server/migrations.ts` that throws if a previously-applied migration file's content changed) is
solid, but the handoff's characterization of *that specific test* overstates what it proves.

## Low Findings

**L1** — `crest_runtime` login-role-specific RLS guarantee (`tests/runtime-role.test.ts`) is
`skipIf(!RUNTIME_DATABASE_URL)` and never runs in CI/local — only the `crest_app` role-switch
behavior is exercised automatically (via PGlite, a real Postgres engine, so this is a low- not
medium-risk gap).

**L2** — Marketplace listing `description` is free text; nothing stops a seller from typing an
exact address into it, which would defeat the DB-level location-privacy allowlist at the content
layer. Not a schema/code defect — a moderation/guidance gap.

**L3** — `pens/[id]/animals`, `pens/[id]/location`, `pens/[id]/observations` are literal URL route
segments using "pens" regardless of species — visible in the browser address bar even though
in-page copy for some of those routes is correctly species-aware. Low severity since URLs are not
typically read as prose, but it is a residual "pen" leak beyond the UI-copy instances in M1.

## Multi-Species Findings

Domain model (`src/domain/species.ts`) is well-designed and genuinely config-driven — verified no
scattered `species === "poultry"`-style conditionals exist in service code, and the unknown/"other"
species fallback is safe (defaults to the more permissive generic profile, not poultry behavior).

UI terminology leak (all hardcode "pen"/"Pen" independent of `areaLabel`):
`record-form.tsx:30,32,34`, `[[...path]]/page.tsx:89,109,112,116,118`, `tasks/new/task-form.tsx:33,35`,
`product-form.tsx:10`, `capture-gallery.tsx:12,13,40`, `environment/[id]/page.tsx:20,21`,
`environment/page.tsx:17`, `pens/[id]/location/page.tsx:23,25`,
`pens/[id]/location/pen-viewer.tsx:10,11,21`, `farms/[id]/map/page.tsx:30,33`, plus the shared CSS
class `.pen-map` (`globals.css:11-13`) reused for the farm-level map. No poultry-specific word
("bird"/"chicken"/"broiler"/"flock") was found leaking outside the poultry profile itself or demo
seed data (`seed.ts:17-19`, which is fine as example content but is the only demo data shipped,
so every fresh install's example farm is poultry-only).

## Multi-Farm Findings

Portfolio and farm-scoped access genuinely enforced at the RLS layer (`crest_can_access_farm`,
restrictive policies cascading through zones/pens/tasks/observations/sensors). Confirmed by
existing tests, not just code reading: cross-org write rejected, restricted staff denied read/write
on a foreign farm including aggregate dashboard numbers (not just row-level filtering — the
capability gate blocks the whole portfolio endpoint for non-owner/manager roles). One residual
design risk: `portfolio()` has no app-level `WHERE organization_id` clause and relies entirely on
RLS — correct in principle (DB-layer defense can't be forgotten by app code) but means an RLS
regression would have zero app-level backstop.

## Manual Farmer Findings

Verified clean. No form or service path (population, mortality, physical count, health
observation, tasks, production cycles, expenses/revenue, photo upload, marketplace listing,
group/individual registration) requires sensor/device/automation data. Location/mapping is fully
optional at every layer, confirmed server-side in `farm-profile.ts:setup()`.

## Animal Intelligence Findings

Automated-observation → population/mortality gating is genuinely enforced at the database layer
(trigger `mortality_verification`), independently of the TypeScript service — confirmed by raw SQL
bypass attempts for all four forbidden paths (no review, acknowledged, rejected, wrong event type),
each rejected with the real Postgres error. Automated count estimates never touch the population
ledger or physical-count evidence; UI terminology correctly distinguishes "official expected
population" from "automated estimate." Local detection positions are bounds-checked against real
pen dimensions and structurally restricted to `method: "external_approximation"` both at the Zod
schema layer and independently at the DB trigger layer — a survey-grade claim is rejected at both.
See High Finding H1 for the one gap found (role-capability gating for population-ledger writes is
TS-only).

## Marketplace Findings

Multi-layer enforcement (RLS + column-level GRANTs + unique indexes + triggers + app checks)
verified against real adversarial SQL run as an unrelated tenant and as buyer/seller roles directly
— self-dealing, self-fulfillment, backward/skipped state transitions, post-acceptance term
rewrites, and audit-trail tampering were all rejected with genuine Postgres permission/constraint
errors, not merely absent app-layer buttons. Public discovery projection is a true column allowlist
(17 fields, confirmed live) with no coordinate/photo/internal-id leakage. See Medium Finding M4
(`reach` field not enforced) and Low Finding L2 (free-text `description` as a self-leak vector).

## Integration Findings

HMAC verification, timestamp-window replay resistance, and payload-hash idempotency all verified
with real error messages, including a same-`external_event_id`-changed-payload rejection. A
cross-org signed-envelope-forgery scenario (org A's authenticated source claiming a farm-name string
that collides with org B's mapping) was constructed and confirmed blocked — the RLS-scoped mapping
lookup makes org B's identically-named mapping invisible to org A's session. Survey123/Crest Track
status is honestly represented in both docs and the live `integrations` UI page — no "connected"
language found anywhere. One functional (not security) gap: `integration_inbox` has no downstream
consumer anywhere in the codebase — accepted envelopes are durably stored but never promoted into
any operational record. This matches what the handoff itself already lists under "Not Implemented,"
so it is a confirmation of a known, disclosed gap rather than a new finding.

## Location Privacy Findings

No leak found via discovery, listing detail, order request, crafted/malformed filters, or the SQL
function body itself — `discover_livestock_listings` is a true column allowlist with parameterized
inputs (a SQL-injection-style crafted filter string returned zero rows, not an error or a bypass).
District-level precision is a genuine explicit per-listing opt-in with no default value in the
schema. The one location-adjacent leak in the whole audit is UX terminology, not data: the farm
map's "Record geographic evidence" panel renders "GeoJSON geometry (EPSG:4326)" and raw
`EPSG:{srid}` to farmers (Medium Finding M2) — a jargon violation, not a privacy violation.

## Authorization Findings

Verified server-side, not UI-hidden, across every domain tested. The most convincing evidence: a
caller that lies about its own role (claims `owner` while its actual DB membership row is
`field_worker`) was rejected because `LivestockService`/`OperationScope` re-derive the role from the
database on every call rather than trusting the caller-supplied value. No endpoint was found that
trusts a client-supplied `organization_id`/`farm_id` — all service construction sites derive these
from the signed session via `resolveContext()`/`currentUser()`. See High Finding H1 for the one
capability-matrix gap found (population-ledger writes lack a DB-level role mirror, unlike every
other sensitive write path audited, which does have one).

## Migration Findings

018-020 are genuinely new (single-commit `git log --follow` per file); 001-017 were never
re-touched after their introducing commit. RLS is `ENABLE`+`FORCE`d on every new table. All 11
`SECURITY DEFINER` functions across all 20 migrations pin `search_path=pg_catalog,public` — zero
exceptions found, which is the one check this audit expected to find at least one miss on and
didn't. No `PUBLIC`/`anon` grants exist anywhere. Trigger logic (state machines, quantity
reservation math, position bounds checks) was read line-by-line with no off-by-one or
comparison-operator bugs found. The one correction: the "reapplies migrations without changing
schema" test name overstates what it checks (see Medium Finding M6) — the real protection is a
separate, solid checksum guard.

## Hosted Database Findings

UNVERIFIED. No hosted Supabase/Postgres credentials are present in this environment's
`.env.local` (only local PGlite/demo-mode variables). Per the audit's own instruction, this is
reported honestly as unverified rather than faked or assumed from the handoff's prior-session
claims about staging.

## UX / Terminology Findings

See Medium Findings M1–M3. Summary: the onboarding/setup flow itself and `FarmPointForm` are
genuinely farmer-friendly and jargon-free (verified — "geometry"/"srid" appear only in hidden form
fields there, never as visible text). The violations are concentrated on two adjacent surfaces not
covered by that clean flow: the device/environment pages ("telemetry", "channel") and the farm
map's geographic-evidence panel ("GeoJSON geometry (EPSG:4326)", raw `EPSG:{srid}`). "Tenant",
"provenance", "automation level", "RLS", "PostGIS", "coordinate frame" were not found in any
rendered UI text — correctly confined to code/comments.

## Test Quality Findings

The existing suite (167 passed / 5 skipped) is genuinely adversarial in significant parts, not just
line-coverage padding: `tests/marketplace-database.test.ts` asserts negative properties (`.not.toHaveProperty`
on privacy-sensitive fields), concurrent-order-oversell races via `Promise.allSettled`, and
cross-tenant rejection; `tests/product-vision-database.test.ts` asserts restricted-staff dashboard
aggregates leak zero rather than just checking a thrown error; `tests/integrations.test.ts` exercises
tamper/replay/wrong-provider/malformed cases with real HMAC signatures. This is real security-relevant
assertion, not merely code execution.

Weaknesses found: (1) `database.test.ts`'s "no schema drift" test doesn't diff schema (M6); (2) the
login-role-specific RLS guarantee (`runtime-role.test.ts`) never runs outside a manually-provided
staging URL, so it's absent from ordinary CI signal (L1); (3) role/capability enforcement for
population-ledger writes has no adversarial test at all (this audit found the gap by reasoning
about the code, not by a failing test — there should be one that attempts the raw-SQL bypass and
currently would pass, which is itself informative that nothing currently exercises this path).

## Playwright Results

**3 failed / 8 passed** (previously unverified this milestone). All three failures
(`tests/e2e/auth.spec.ts:108`, `tests/e2e/tasks.spec.ts:73`, `tests/e2e/spatial.spec.ts:113`) are
the identical Playwright strict-mode violation: `getByText(worker.email)` matches both a `<td>`
table cell and a `<summary>` element. This was not root-caused further within this audit's scope —
most likely a test-locator specificity bug (the member list appears to render the email in two
places, e.g. a collapsed `<details><summary>` alongside a table row), but it was not confirmed
whether this reflects unintended duplicate UI rendering. **This should be the first thing the next
engineer fixes or triages** — three real, reproducible local E2E failures should not sit
unaddressed, and the audit's instructions explicitly required not hiding failing/skipped results.
No new Playwright journeys were added per the audit's explicit scope restriction ("do not implement
these during audit" / focus on breaking existing claims, not building new features) — the audit
prioritized root-causing existing claims over adding new coverage given the volume of findings
already present.

## Corrections Made During Audit

None to application code — per the audit brief's explicit scope restriction ("DO NOT add new
product features. DO NOT redesign the application."), and because no defect was severe enough to
require an in-audit hotfix (no critical/security finding was found that couldn't wait for a
deliberate follow-up commit). This document itself is the only artifact added.

## Remaining Corrections

1. Fix or triage the 3 Playwright strict-mode failures (M5) — first priority, concrete and
   reproducible.
2. Correct `docs/PROGRESSIVE_ONBOARDING.md`'s false Nigeria LGA claim (M3) — one-line doc fix.
3. Remove/replace "Pen"/"pen" hardcoded UI copy with `areaLabel`-driven text across the ~15 sites
   listed in Multi-Species Findings (M1).
4. Remove or plain-language the "telemetry"/"channel"/"GeoJSON geometry (EPSG:4326)"/raw-`EPSG:`
   copy on the device/environment and farm-map pages (M2).
5. Either enforce `reach` in `discover_livestock_listings`'s `WHERE` clause or remove/relabel it so
   it doesn't imply an audience restriction it doesn't provide (M4).
6. Add a DB-level role/capability backstop for `population_events` inserts, mirroring the pattern
   already used for `animal_observation_mortality` (H1).
7. Rename or rewrite `database.test.ts`'s "reapplies migrations without changing schema" test (or
   add a real schema-diff assertion) so its name matches what it actually checks (M6).

## Features That Must NOT Be Called Working

- **Nigeria LGA/district selection** — no seeded data exists; it is free text like every other
  country, contrary to `PROGRESSIVE_ONBOARDING.md`.
- **Marketplace `reach`-based audience restriction** — the field exists and is displayed but
  enforces nothing.
- **Integration → operational record promotion** — `integration_inbox` rows are durably stored and
  provenance-validated but never become a `field_observations` row or any other operational record;
  this was already disclosed in the handoff's "Not Implemented" list and remains true.
- **Local Playwright E2E as a currently-green signal** — 3 of 11 specs fail; do not report this
  suite as passing until root-caused.
- Everything the handoff itself already labeled NOT IMPLEMENTED (payments, offline/sync, edge
  gateway, camera calibration, behaviour-rule engine, walk-to-map, drop-pin-on-map) remains
  correctly not implemented — no evidence found that any of these were quietly built or partially
  built beyond what the handoff already disclosed.

## Production Risks

Same infrastructure-level blockers as previously documented (not re-audited here) plus: (1) the
population-ledger role-capability gap (H1) should be closed before any production deployment where
raw-SQL access to the `crest_app` role is even theoretically reachable (e.g. via a future admin
tool or a compromised integration endpoint); (2) the three Playwright failures mean the local E2E
suite cannot currently be trusted as a pre-deploy gate; (3) hosted-Postgres/RLS behavior remains
genuinely unverified against the real Supabase project in this environment (no credentials
available) — the local PGlite-based verification is strong but is not a substitute for confirming
the same RLS policies behave identically under real Postgres role/connection-pooling behavior.

## Product Vision Drift

No evidence of drift in the security/domain-integrity direction — if anything, the code is *more*
conservative than several of its own docs claim (Survey123/Crest Track docs undersell rather than
oversell; the integrations audit agent noted the docs are "unusually candid"). The drift found is
in the opposite direction: onboarding/UX docs and copy have started to overstate simplicity
(Nigeria LGA claim) and undershoot the Product Constitution's plain-language requirement (jargon on
device/map pages) as more surfaces were added across sessions, with no design/copy review pass to
catch it — consistent with a multi-species terminology system that was built correctly at the
domain layer but not consistently threaded through every UI surface added since.

## Recommended Next Task

Fix the 3 Playwright strict-mode failures (M5) first — they're concrete, reproducible, and
currently the only "is the product actually working end-to-end in a browser" signal that's
red. Then close the population-ledger role-capability gap (H1), since it's the one place this audit
found where a sensitive write path lacks the DB-level defense-in-depth every comparable path
(marketplace orders, mortality verification, listing mutation) already has.

---

## Final Verification Results (this session)

- **Unit/integration tests:** `167 passed | 5 skipped` (19 test files, 1 fully skipped) — unchanged
  from the handoff's prior figure; re-run and confirmed, not assumed.
- **Typecheck:** clean (`tsc --noEmit`, zero errors).
- **Lint:** clean (`eslint src tests scripts *.ts *.mts *.mjs`, zero errors/warnings).
- **Build:** succeeded (`next build`, Turbopack, all routes compiled).
- **npm audit:** `found 0 vulnerabilities`.
- **Local Playwright:** `3 failed | 8 passed` — see Playwright Results above. Not hidden, not
  rounded up.
- **Hosted Postgres/Supabase verification:** UNVERIFIED — no credentials available in this
  environment; not faked.

---

## Follow-Up: Post-Audit Corrections (separate session)

A tightly-scoped correction pass closed every item in "Remaining Corrections" above. Full detail,
exact numbers, and reasoning are in `docs/POST_AUDIT_CORRECTIONS_HANDOFF.md`; summary here so this
audit document stays a complete record on its own:

1. **Playwright (M5):** root-caused as a genuine test-locator specificity bug, not duplicate UI —
   the member table row and the separate "Staff farm access" `<details><summary>` are two
   legitimate, differently-purposed widgets that both legitimately render the same email. Fixed by
   scoping the three assertions to `getByRole("cell", { name: worker.email, exact: true })`.
   Playwright is now 11/11 passing locally (was 8 passed / 3 failed).
2. **H1 (population-ledger DB backstop):** closed via migration
   `021_population_ledger_capability_backstop.sql` — a `RESTRICTIVE` `INSERT` policy on
   `population_events` and `physical_count_observations`, backed by `SECURITY DEFINER` function
   `crest_can_write_evidence`, mirroring the existing `crest_can_access_farm` pattern. 10 new
   adversarial tests in `tests/population-ledger-security.test.ts`, run against both local PGlite
   and real hosted Supabase Postgres (PASS on both).
3. **M1 (Pen terminology leak):** partially fixed — the zone/area listing page and photo gallery
   now read `areaLabel` from the species profile; the pre-species-selection creation form and the
   generic multi-location dropdown label were deliberately left as-is (documented reasoning in the
   handoff) because they are asserted by name across multiple Playwright specs and fixing them
   fully would require either client-side dynamic relabeling or a broader product decision this
   pass did not want to make unilaterally.
4. **M2 (jargon):** fixed — "Recent telemetry" → "Recent sensor readings", "Configure measurement
   channel"/"Add measurement channel" → "Configure a sensor reading type"/"Add reading type",
   "GeoJSON geometry (EPSG:4326)" → plain-language copy with EPSG/GeoJSON detail moved behind a
   `<details>` "Technical details" disclosure rather than deleted.
5. **M3 (Nigeria LGA claim):** corrected `docs/PROGRESSIVE_ONBOARDING.md` to state plainly that
   only states are seeded and LGA is free text (Option B) — no trustworthy 774-LGA dataset exists
   in this repo to implement Option A honestly.
6. **M4 (marketplace `reach`):** Option B — the seller-facing "Market reach" picker was removed
   from the listing form; `reach` now defaults to `national` server-side and the column/value are
   kept for compatibility. Enforcing it for real would require a buyer-location feature that does
   not exist, which is out of scope for a correction pass.
7. **L2 (listing description privacy):** added a non-intrusive hint near the description field in
   `src/app/marketplace/new/page.tsx` pointing sellers at the structured location fields instead of
   typing an address into free text.
8. **M6 (misnamed test):** `database.test.ts`'s migration-idempotency test renamed to describe what
   it actually asserts.
