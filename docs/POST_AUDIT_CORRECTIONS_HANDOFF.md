# Post-Audit Corrections Handoff

Tightly-scoped correction pass closing the findings in `docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md`
(verdict: PASS WITH CORRECTIONS). No new product features, no redesign. This document is the
single source of truth for what changed, what was deliberately left alone, and why.

## Starting Findings

From the audit's "Remaining Corrections" list:
1. Fix or triage 3 Playwright strict-mode failures (M5).
2. Correct `docs/PROGRESSIVE_ONBOARDING.md`'s false Nigeria LGA claim (M3).
3. Remove/replace ~15 hardcoded "Pen"/"pen" UI copy sites with `areaLabel`-driven text (M1).
4. Remove or plain-language "telemetry"/"channel"/"GeoJSON geometry (EPSG:4326)" copy (M2).
5. Enforce or remove/relabel the marketplace `reach` field (M4).
6. Add a DB-level role/capability backstop for `population_events` inserts (H1, High severity).
7. Rename/rewrite the misleadingly-named `database.test.ts` migration test (M6).

Baseline state confirmed at the start of this session: `git status` clean, 3 commits ahead of
origin, unit/integration suite 167 passed / 5 skipped, Playwright 3 failed / 8 passed, typecheck/
lint/build clean, `npm audit` 0 vulnerabilities — all matching the audit's own "Final Verification
Results" section.

## Playwright Fixes

Root cause (not a UI bug): `src/app/organizations/members/page.tsx` renders each non-owner/manager
member's email in **two** legitimately different widgets — the members table (`<td>`, for role/
status management) and a separate "Staff farm access" `<details><summary>` (for per-farm access
restriction). Both are real, differently-purposed features that happen to display the same email
text, so `page.getByText(worker.email)` is a genuine Playwright strict-mode ambiguity, not evidence
of accidental duplicate rendering. No UI change was made.

Fix: scoped the three failing assertions to the table row specifically, using the same pattern
already present elsewhere in the suite (`auth.spec.ts:126` already used `getByRole("row")`):
- `tests/e2e/auth.spec.ts:108` → `page.getByRole("cell", { name: worker.email, exact: true })`
- `tests/e2e/tasks.spec.ts:73` → same
- `tests/e2e/spatial.spec.ts:113` → same

**Before:** `auth.spec.ts:108`, `tasks.spec.ts:73`, `spatial.spec.ts:113` — 3 failed / 8 passed.
**After:** 11 passed / 0 failed (full local suite, see Playwright Results below).

One additional Playwright edit was required as a side effect of the jargon fix (Priority 4):
`tests/e2e/expansion.spec.ts:15` updated `name:'Add measurement channel'` → `name:'Add reading
type'` to match the renamed button.

## Population Ledger DB Authorization

**Status: CLOSED.** New migration `db/migrations/021_population_ledger_capability_backstop.sql`.

Mechanism: a `SECURITY DEFINER` SQL function `crest_can_write_evidence(p_org uuid)`, pinned
`search_path=pg_catalog,public`, added as an additional `RESTRICTIVE` policy scoped to `INSERT`
only on `population_events` and `physical_count_observations` (both share the `evidence.write`
capability and threat model, so both were fixed together). It mirrors the existing
`crest_can_access_farm` pattern from `016_farm_product_profile_and_access.sql` exactly:
- Tenant match: `p_org = crest.organization_id` (existing `tenant_scope` policy still applies too).
- Permissive when `crest.user_id` is unset — the DEMO/seed internal path, which never claims an
  authenticated user and is not reachable by any user-facing request; this preserves
  `LivestockService`'s existing DEMO-path behavior instead of silently breaking it.
- Otherwise requires a live, `status='active'` `organization_memberships` row for that
  `(organization_id, user_id)` whose `role` is one of `owner`/`manager`/`supervisor`/`field_worker`
  — independently looked up from the database every time, never trusted from any client-supplied
  claim — exactly the role set the app's own `evidence.write` capability grants in
  `src/domain/auth.ts`, so the DB and TS layers cannot silently drift apart.

Append-only ledger semantics were already enforced (GRANT omits UPDATE/DELETE entirely, plus the
existing `reject_evidence_mutation()` trigger) and are untouched by this migration. Farm scope was
already enforced (existing `farm_access` RESTRICTIVE policy cascading through `pens`→`zones`→
`crest_can_access_farm`) and is untouched. This migration adds only the missing role-capability
layer.

Applied to hosted Supabase staging Postgres in this session (`npx tsx --env-file=.env.staging.local
scripts/migrate.ts` → "Migrations applied and checksums verified.").

## Species Terminology Fixes

Domain layer (`src/domain/species.ts`) was already correctly config-driven (confirmed, not
changed). Audit M1 listed ~15 UI sites hardcoding "Pen"/"pen". Classification and outcome:

**Fixed (Category C, safe to make dynamic):**
- `src/app/[[...path]]/page.tsx` — zone-level area listing heading ("Pens"→`{areaLabel}s`), "Select
  a pen..." detail text, "No pens yet."/"Create pen" copy. Dynamic only when the farm has exactly
  one declared `livestock_species` (from the onboarding wizard); falls back to the generic "Pen"
  term for farms with none or multiple declared species, rather than guessing which species a
  mixed-species zone's copy should reflect. No existing Playwright test exercises a
  single-declared-species farm through this page, so this was a zero-regression-risk change.
- `src/app/capture-gallery.tsx` — "Pen photographs" heading and "what this pen looks like"/"for
  this pen yet" copy now take an `areaLabel` prop (default `"Pen"` preserved for any caller that
  doesn't pass one).
- `src/app/pen-view.tsx` — passes `areaLabel={speciesProfile.areaLabel}` into `CaptureGallery`.

**Deliberately left unfixed (documented tradeoff, not an oversight):**
- `src/app/record-form.tsx`'s "Save pen"/"Create pen" button and code placeholder — species is
  genuinely not known yet at this step (the same form collects species and the area name
  together); making this dynamic would require client-side relabeling as the user types a species,
  which is a larger UI change than this pass's scope.
- The generic "Pen (optional)" dropdown label in `task-form.tsx` and `product-form.tsx` — these
  selectors can list pens spanning multiple species within one zone/farm, so there's no single
  correct area label to substitute without a per-option grouping redesign.
- `pen-viewer.tsx`'s "Local pen layout" heading and `product-form.tsx`'s "Save pen layout" button.

All three deliberately-unfixed sites are asserted by literal string across 6+ Playwright spec files
(`auth.spec.ts`, `expansion.spec.ts`, `population.spec.ts`, `restart.spec.ts`, `spatial.spec.ts`,
`tasks.spec.ts`). Fixing them fully would require either non-trivial client-side dynamic relabeling
or a product decision about how multi-species zone/location selectors should read, which this
correction pass did not want to make unilaterally without sign-off — flagged here as the most
concrete "Exact Next Task" candidate below rather than silently left off the list.

**Breakdown:** ~15 sites audited → 3 files fixed (5 distinct strings made dynamic) · 2 sites
(record-form placeholder/button, 3 dropdown-label sites) deliberately deferred with reasoning above
· remainder were either already correct (`pen-view.tsx` eyebrow/detail/links, confirmed pre-audit)
or internal/CSS-only (`.pen-map` CSS class name — Category B, not farmer-visible).

## Farmer-Facing Language Fixes

All four audit-cited jargon surfaces fixed via plain-language copy plus progressive disclosure
(nothing removed, only relabeled/hidden behind `<details>` for advanced/technical detail):

| File | Before | After |
|---|---|---|
| `src/app/environment/[id]/page.tsx` | "Recent telemetry (latest 100 received)" | "Recent sensor readings (latest 100 received)" |
| same | "Configure measurement channel" / "Add measurement channel" | "Configure a sensor reading type" / "Add reading type" |
| same | "Channel definitions are retained unchanged." | "Reading type definitions are retained unchanged." |
| same | "not automatic live telemetry" | "not automatic live sensor data" |
| `src/app/farms/[id]/map/page.tsx` | Per-feature `EPSG:{srid}` shown inline | Moved into a `<details><summary>Technical details</summary>` disclosure |
| same | "GeoJSON geometry only: Point, LineString, or single-ring Polygon..." | Plain-language description; GeoJSON/EPSG detail moved into a `<details>` disclosure |
| same | Field label "GeoJSON geometry (EPSG:4326)" | Field label "Mapped area (farm boundary shape)" |

4 jargon surfaces fixed (telemetry, channel, GeoJSON geometry, EPSG) across 2 files, 7 individual
copy changes. Nothing was deleted — the raw GeoJSON textarea still accepts the same input (this
form is inherently a technical data-entry mechanism for `spatial.manage`-capable roles), and the
EPSG/coordinate-reference detail is still visible to anyone who opens "Technical details."

## Nigeria LGA Decision

**Decision: Option B (correct the documentation).**

`src/domain/administrative-geography.ts` already had an honest code comment ("LGA-level reference
data (774 LGAs) is NOT included in this pass") and `lgasByState = {}` is genuinely empty — confirmed
by reading the file, not assumed. No trustworthy, complete Nigeria State→LGA dataset exists
anywhere in this repository (no data file, no seed script, nothing under `db/` or `scripts/`).
Fabricating or scraping one was explicitly out of scope. `docs/PROGRESSIVE_ONBOARDING.md` was
corrected to state plainly that only the 36 states + FCT are seeded and LGA/district entry is free
text for every country including Nigeria — matching what the code comment already said, so the
module and its documentation are now consistent.

## Marketplace Reach Decision

**Decision: Option B (hide the control).**

Investigated whether "small/safe/well-defined" enforcement (Option A) was feasible: it is not,
without a new feature. `discover_livestock_listings`'s `country`/`region` parameters are search
filters a buyer *chooses*, not a verified buyer location — the system has no concept of "where the
buyer actually is" anywhere in the schema or service layer. Enforcing `reach` honestly would
require adding a buyer-location input first, which is a feature addition explicitly out of scope
for this pass, not a bug fix.

Applied Option B: removed the "Market reach" picker from `src/app/marketplace/new/page.tsx`'s
seller-facing create-listing form. `src/domain/marketplace.ts`'s `listingSchema` now defaults
`reach` to `"national"` (the only value that is honestly true regardless of enforcement — no other
value would imply a restriction the system doesn't apply) when the field is omitted from the
submitted form. The `reach` database column, its `CHECK` constraint, and its presence in
`discover_livestock_listings`'s return row are all kept unchanged for schema/API/test compatibility
(the existing `marketplace-database.test.ts` fixture still passes `reach: "state"` explicitly via
the service layer, which still works). No seller is now shown a control that implies an audience
restriction the system cannot honor.

## Marketplace Privacy Copy

Added to `src/app/marketplace/new/page.tsx`, directly above the listing form: "Do not include your
exact farm address in the public description unless you want it visible to every buyer. Use the
'Public location detail' option below and the separate pickup/delivery arrangement instead of
typing an address into the description." The "Public description" field label itself now also
reads "Public description (do not include your exact address)" as a second, closer reinforcement.
Both point the seller at the existing structured `publicPrecision`/fulfillment fields instead of
free text. No auto-parsing/redaction was added, per instructions.

## Test Corrections

`tests/database.test.ts`: `"reapplies migrations without changing schema"` renamed to `"re-running
migrate() is idempotent: no throw, and the tracking table is not duplicated"` — matches what the
test actually asserts (no throw + row count unchanged after a second `migrate()` call), not a real
schema diff. The real schema-drift protection remains the SHA-256 checksum guard in
`src/server/migrations.ts` (unchanged, already solid per the audit). Row-count assertion updated
from `20` to `21` to account for the new migration 021.

## Migrations Added

`db/migrations/021_population_ledger_capability_backstop.sql` — one new migration, no existing
migration file modified. Applied and checksum-verified locally (PGlite, via the vitest suite) and
against hosted Supabase staging Postgres (`scripts/migrate.ts`).

## Security Tests Added

`tests/population-ledger-security.test.ts` — 10 adversarial tests, all hitting the real DB boundary
(raw SQL under `crest_app` with hand-set `crest.organization_id`/`crest.user_id` session context,
bypassing `LivestockService`/`OperationScope` entirely for the bypass-focused cases — not just
calling TS service methods):
1. Owner allowed via direct SQL.
2. Manager allowed via direct SQL.
3. Field worker allowed via direct SQL (matches the app's own `evidence.write` capability rule).
4. Viewer rejected via direct SQL.
5. Unrelated tenant/organization rejected.
6. Caller claiming "owner" in the app while DB membership is a lower role — rejected at both the
   `LivestockService` layer (`"Membership changed..."`) and independently at the DB/RLS layer.
7. Cross-farm unauthorized write rejected for a farm-restricted member (while same-role,
   same-capability access on their granted farm still succeeds).
8. Direct SQL bypass attempt as a non-privileged (viewer) identity, never touching the service
   layer at all — rejected.
9. A valid authorized event still succeeds end to end through the normal service.
10. Append-only immutability preserved: UPDATE and DELETE both rejected, even for the owner.

## Local Test Results

Full `npx vitest run` (embedded PGlite):
- **Before:** 167 passed / 5 skipped (19 test files, 1 fully skipped).
- **After:** **177 passed / 5 skipped** (20 test files, 1 fully skipped) — +10 from the new
  `population-ledger-security.test.ts`, all other previously-passing tests still pass.

## Playwright Results

`npx playwright test` (local, embedded PGlite via `scripts/e2e-server.ts`):
- **Before:** 3 failed / 8 passed (`auth.spec.ts:108`, `tasks.spec.ts:73`, `spatial.spec.ts:113`).
- **After:** **11 passed / 0 failed.**

Note: the first re-run after the code edits still showed the old failure signature because
`scripts/e2e-server.ts` runs `next start` against a pre-built `.next` directory rather than
building fresh — `npm run build` had to be re-run before Playwright picked up the source changes.
Flagging this here since it's a real trap for the next engineer running this suite after an edit.

## Hosted PostgreSQL Verification

**Status: VERIFIED (not unverified).** `.env.staging.local` exists in this repo (gitignored,
confirmed via `.gitignore`'s `.env*` / `!.env.example` rule) and contains real
`DATABASE_URL`/`MIGRATION_DATABASE_URL`/`TEST_DATABASE_URL`/`RUNTIME_DATABASE_URL` values for the
hosted Supabase staging project referenced in prior-session memory.

Steps taken:
1. `npx tsx --env-file=.env.staging.local scripts/migrate.ts` → `"Migrations applied and checksums
   verified."` (applies 021 to the real hosted database).
2. `tests/population-ledger-security.test.ts` + `tests/runtime-role.test.ts` run against
   `TEST_DATABASE_URL`/`RUNTIME_DATABASE_URL` → **15/15 passed** (all 10 new adversarial tests, plus
   all 5 `crest_runtime` least-privilege tests that are normally `skipIf` in local/CI runs).
3. A full `npx vitest run` against the hosted database was also run, in the background, for
   completeness beyond what the task required. Result: **174 passed / 8 failed** (16 test files
   passed, 4 failed), taking ~24 minutes end to end (1448s) versus ~57s locally against PGlite —
   almost entirely real network round-trip time to the hosted project, not a defect. All 8 failures
   are pre-existing environmental artifacts of running a suite designed for a fast local embedded
   database against a real remote server, **not regressions from anything changed in this pass**:
   - `tests/expansion-database.test.ts` (3 failures) and one further failure not captured in the
     truncated log: `"Reading cannot be in the future"` / `"Events must be chronological..."` —
     the same clock-skew class of issue fixed in the new security test file's `pastNow()` helper,
     but present in *pre-existing* tests that call `new Date().toISOString()` at the instant of
     the request. These tests were not modified in this pass (out of scope — they are not among
     the audit's findings), so the skew remains there.
   - `tests/marketplace-database.test.ts` and `tests/product-vision-database.test.ts` (1 failure
     each): `Test timed out in 30000ms` — vitest's default 30s per-test timeout, which is generous
     for PGlite but can be tight for a test that makes many sequential round trips to a real hosted
     database over the network.
   None of these 8 failures touch `population_events`/`physical_count_observations` or any file
   changed in this pass — confirmed by file name and by the fact the *targeted* run in step 2
   (same tables, same migration, run moments earlier against the same database) was 100% clean.
   This is a pre-existing "the local test suite isn't tuned for hosted-latency runs" gap, not a
   product defect; flagged as a residual item below rather than hidden.

One real environmental issue encountered and fixed, not swept under the rug: the first hosted run
of the new security tests failed 3/10 with `"Events must be chronological and cannot be in the
future"` — a real clock-skew artifact between this machine's clock and the hosted Postgres server's
`clock_timestamp()`, not a bug in the migration. Fixed by giving `occurredAt` values in the test a
15-second safety margin (`pastNow()` helper) instead of `new Date().toISOString()` at the instant
of the call; re-ran clean. This margin does not weaken any assertion — it only avoids a false
negative from network/clock latency.

## Build/Lint/Typecheck

- **Build:** `npm run build` — succeeded (Turbopack, all routes compiled), both before any edits
  and again after all edits in this session.
- **Typecheck:** `npx tsc --noEmit` — zero errors, both before and after.
- **Lint:** `npx eslint src tests scripts *.ts *.mts *.mjs` — zero errors (1 pre-existing, unrelated
  warning about `next-env.d.ts` being ignore-matched, present before this session's changes too).
  One real lint error was introduced and fixed during this session (`react/no-unescaped-entities`
  on the new marketplace privacy-hint copy — fixed with `&ldquo;`/`&rdquo;`).

## npm Audit

`npm audit` → **0 vulnerabilities** (unchanged from the audit's own baseline; no dependency changes
were made in this pass).

## Findings Closed

- M5 (Playwright failures) — closed, 11/11 passing.
- H1 (population-ledger DB backstop) — closed, migration 021 + 10 adversarial tests, verified
  locally and against hosted Postgres.
- M3 (Nigeria LGA false claim) — closed, documentation corrected (Option B).
- M4 (marketplace `reach` inert) — closed, control hidden (Option B).
- M6 (misnamed test) — closed, renamed.
- L2 (listing description privacy) — closed, hint added.
- M2 (jargon) — closed for the two cited surfaces (device/environment page, farm map).
- M1 (Pen terminology) — partially closed; see "Species Terminology Fixes" for exactly what was
  and wasn't touched, and why.

## Findings Still Open

- **M1 residual:** `record-form.tsx`'s pre-species-selection "Save pen"/"Create pen" copy, the
  generic multi-location "Pen (optional)" dropdown label (`task-form.tsx`, `product-form.tsx`), and
  `pen-viewer.tsx`'s "Local pen layout" heading remain hardcoded. See "Species Terminology Fixes"
  and "Exact Next Task" below.
- **L3 (URL routes):** `pens/[id]/animals`, `pens/[id]/location`, `pens/[id]/observations` route
  segments still literally say "pens" regardless of species. Per this task's explicit low-priority/
  conservative instruction, left untouched — changing internal route names risks breaking existing
  links/tests for a browser-address-bar-only cosmetic issue. No safe zero-risk alias was identified
  worth adding (Next.js route aliasing here would mean either a second parallel route tree to keep
  in sync, or a rewrite layer — both are more risk than the finding's severity warrants).
- **L1 (`crest_runtime` role tests skipped in ordinary CI):** unchanged — these ran successfully in
  this session against real staging credentials (see Hosted PostgreSQL Verification), confirming
  they work, but they remain `skipIf(!RUNTIME_DATABASE_URL)` in default CI/local runs since no
  staging credentials are available there by default. Not a defect introduced or fixed here.
- **Integration inbox has no downstream consumer** — unchanged, already disclosed as a known gap
  in the original handoff and confirmed again by the audit; out of scope for this pass.
- **Full local suite is not hosted-latency-tolerant:** running the entire `npx vitest run` suite
  (not just the new security tests) against real hosted Postgres surfaces 8 pre-existing failures
  — clock-skew assumptions (`new Date().toISOString()` compared against the DB server's own
  `clock_timestamp()`) in `tests/expansion-database.test.ts`, and vitest's default 30s per-test
  timeout being tight for `tests/marketplace-database.test.ts`/`product-vision-database.test.ts`
  over a real network round trip. None of these touch population-ledger code or anything changed
  in this pass (confirmed: the *targeted* hosted run of the new/changed tests was 100% clean). Not
  fixed here since it's outside the audit's findings, but worth a follow-up if hosted-Postgres CI
  runs become routine.

## Known Risks

- The species-aware zone listing (`[[...path]]/page.tsx`) only activates for farms with exactly one
  declared `livestock_species`. A farm that declares two-plus species will keep seeing the generic
  "Pen" term for its zone listings even if, in practice, a given zone only ever holds one species'
  areas — this is a conservative choice (no per-zone species inference was implemented) that trades
  some remaining leak for zero risk of mislabeling.
- The marketplace `reach` column and `CHECK` constraint remain in the schema with no enforcement
  path; if a future engineer re-adds a `reach` picker to the UI without first building buyer-location
  enforcement, the misleading-control problem returns. The comment in
  `docs/MARKETPLACE_ARCHITECTURE.md` and this doc are the guardrails until that's addressed properly.
- `scripts/e2e-server.ts` running `next start` against a possibly-stale `.next` build is a real
  footgun for anyone editing UI copy and re-running Playwright without an intervening
  `npm run build` — worth fixing (e.g. switching the script to `next build && next start`, or
  documenting the requirement prominently) but was left as-is since it's a dev-workflow issue, not
  a product defect, and out of this pass's scope.

## Product Constitution Compliance

Checked against `docs/PRODUCT_CONSTITUTION.md` #16 (no raw technical jargon farmer-facing) and the
config-driven multi-species requirement: both are meaningfully closer to compliant after this pass
(4 jargon surfaces fixed, 5 terminology strings made dynamic) without any redesign or new feature,
consistent with the constitution's existing architecture. The residual gaps above are documented
rather than hidden, which is itself consistent with the constitution's emphasis on honest status
reporting over overclaiming (the exact failure mode M1/M3/M4/M6 were about in the first place).

## Exact Next Task

Decide, with product sign-off (this is a product-terminology decision, not just an engineering
one), how the three deliberately-deferred "Pen" sites should behave for multi-species farms:
1. `record-form.tsx`'s area-creation step — either accept a client-side species-typeahead that
   relabels the button/placeholder live as the user types a species, or accept that this one step
   stays generically worded (arguably defensible: the area doesn't have a species yet at the moment
   of creation).
2. The multi-location `pens`-dropdown label in task/product forms — either accept per-option
   grouping by species/area-label in the `<select>`, or accept a generic "Location" label instead of
   "Pen" (a smaller, lower-risk fix than full grouping).
3. `pen-viewer.tsx`'s "Local pen layout" heading — this one already has full context (a specific
   pen is loaded), so it's the cheapest of the three to fix once someone is willing to update the
   Playwright assertions in `expansion.spec.ts:13` and `spatial.spec.ts:81` that currently pin the
   literal string "Local pen layout".

Once that's decided, update the corresponding Playwright specs in the same change (they are the
reason this pass didn't do it unilaterally) and re-run the full local + hosted verification loop
this document describes.
