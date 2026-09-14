# Crest Livestock Product Vision Expansion Handoff

Written at the end of a continuation session that resumed work a prior session ("Astra") started
and did not finish logging/committing. Nothing prior was overwritten; this session inspected the
existing uncommitted work, verified it against the real code and test suite, wrote the remaining
required documentation, and committed the milestone. See
`docs/SONNET_PRODUCT_VISION_EXPANSION_LOG.md` for the checkpoint trail.

## Starting State

15 tracked migrations plus an already-complete `docs/PRODUCT_CONSTITUTION.md` (all 22 principles),
species profiles, administrative geography, guided optional setup, farm-access RLS, group/
individual animal registries, and the automated-observation-with-human-verification workflow
(migrations 016–017, committed as `3daf8d5`). On top of that committed baseline, this session found
**uncommitted, untested-in-CI work already present on disk**: migrations 018–020, a full
marketplace domain/service/UI, a full external-integration domain/service/UI, and location/
evidence-integrity hardening. This session verified that work (tests, typecheck, lint, build, npm
audit all clean) rather than rebuilding it, then wrote the documentation the brief requires and
committed everything together.

## Product Constitution

**WORKING.** `docs/PRODUCT_CONSTITUTION.md` exists with all 22 required principles, adopted
2026-09-13, predating this session. Left unmodified — it was already correct.

## Multi-Farm / Multi-Location

**WORKING.** `FarmProfileService.portfolio()` (`src/server/farm-profile.ts`) returns every farm in
the organization with species present, expected population, active cycle count, task exceptions,
and urgent observation count in one query. Farm-scoped access control exists (a staff member can
be restricted to specific farms via RLS, per the "Farm and evidence milestone" checkpoint). No
cross-farm map view exists yet.

## Geographic Onboarding

**WORKING** for country/state/LGA/locality capture and for precise point capture; **NOT
IMPLEMENTED** for drop-pin-on-map. See `docs/PROGRESSIVE_ONBOARDING.md`. Nigeria gets a seeded
LGA list (`src/domain/administrative-geography.ts`); every other country uses free-text
region/district entry — the architecture is not hardcoded to one country.

## Progressive Onboarding

**WORKING** as a single guided form with optional/deferrable sections (location, species, starting
areas, sensors question), not as a literal multi-screen stepper. See
`docs/PROGRESSIVE_ONBOARDING.md` for the exact gap analysis against the brief's step-by-step
description.

## Multi-Species Configuration

**WORKING.** `src/domain/species.ts` — six species profiles (poultry, goat, sheep, cattle, pig,
rabbit) plus a generic fallback, driving terminology, relevant events, and marketplace product
eligibility without per-species branching in forms. See `docs/MULTI_SPECIES_ARCHITECTURE.md`.

## Species Implemented

Poultry, goat, sheep, cattle, pig, rabbit — plus an "other" fallback so an unrecognised species
string never blocks farm creation.

## Group Management

**WORKING.** `livestock_groups` table, species-matched by trigger to its area.

## Individual Animal Management

**WORKING** where species-appropriate. `individual_animals` + `individual_animal_events`
(health_observation, weight, breeding_status, vaccination, deworming), gated per species by
`supportsIndividualTracking` (poultry: group-only, rejected with an explicit "not configured"
error if attempted).

## Manual Farmer Experience

**WORKING.** Farm/area/group creation, population recording, mortality, physical counts, health
observations, tasks, production cycles, expenses/revenue, photos, and farm mapping all function
without any sensor configured. The setup form's sensor question explicitly states choosing an
option "does not activate automation."

## Automation Capability Model

**WORKING** at a basic level: `automation_level` field observed on farm records (`MANUAL` by
default per `tests/product-vision-database.test.ts`). A full MANUAL/ASSISTED/AUTOMATED capability
matrix beyond that single field was not found and should be verified/extended by a follow-up
session rather than assumed complete.

## Sensor Onboarding

**WORKING** (pre-existing, not part of this session's changes) via the existing sensor placement/
channel architecture (migrations 007, 011).

## Automated Animal Observation

**WORKING** end-to-end as a domain + verification workflow; **NOT IMPLEMENTED** as an actual
detection model. See `docs/ANIMAL_INTELLIGENCE_ARCHITECTURE.md`. Database-enforced review state
machine (`detected → acknowledged/verified/rejected → resolved`); mortality evidence requires an
explicit verified review plus an explicit mortality submission — cannot happen automatically at
any layer.

## Automated Count

**WORKING** as a stored, separate figure (`estimated_count` observation type) that never
overwrites `population_events`; test `product-vision-database.test.ts` explicitly asserts the
expected population and physical-count list are untouched by an ingested automated estimate.

## Possible Mortality / Inactivity Workflow

**WORKING** as domain + verification gating (see Automated Animal Observation above). **NOT
IMPLEMENTED**: any actual inactivity-detection logic — no "no movement for X hours" rule or any
other detection rule exists; only the storage/review/gating scaffolding does.

## Species Behaviour-Rule Status

**NOT IMPLEMENTED.** Every species profile's `behaviour.validation` is literally
`"NOT_VALIDATED"`. No age/time-of-day/context rule engine exists.

## Local Detection-Location Status

**ARCHITECTURE READY.** `local_position` on `automated_animal_observations` is validated by
trigger to fall within the pen's own recorded dimensions and must be tagged
`method: "external_approximation"` — the schema refuses to let a detection claim survey precision.
No camera-to-local-coordinate calibration pipeline exists; a detection's position must currently be
supplied already-approximated by whatever produced it.

## Walk-to-Map Status

**NOT IMPLEMENTED.** No continuous-GPS-trace boundary capture exists. Point capture exists
(`farm-point-form.tsx`: "Use My Location" / manual entry), but not a walking-boundary flow, and
not "drop pin on map."

## Offline / Sync Status

**NOT IMPLEMENTED.** No client queue, no service worker, no IndexedDB buffering. Every write
requires connectivity at submission time. Design only: `docs/OFFLINE_AND_SYNC_ARCHITECTURE.md`.

## Edge Gateway Status

**NOT IMPLEMENTED.** No gateway service or firmware. Design only:
`docs/EDGE_GATEWAY_ARCHITECTURE.md`.

## Integration Framework

**WORKING** as a contract + ingestion pipeline (envelope schema, HMAC signature verification,
idempotent inbox, explicit farm mapping requirement) tested against fixtures only. See
`docs/INTEGRATIONS_ARCHITECTURE.md`.

## Survey123 Status

**ARCHITECTURE READY / EXPERIMENTAL.** Adapter contract exists and is tested against a
hand-written fixture. No live ArcGIS connection has ever been attempted; no bridge/relay for
ArcGIS's non-Crest-shaped webhook delivery exists. See `docs/SURVEY123_INTEGRATION.md`.

## Crest Track Status

**ARCHITECTURE READY / EXPERIMENTAL.** Contract defined (pass-through adapter, since Crest Track
does not exist yet as a product to diverge from the shared envelope). See
`docs/CREST_TRACK_INTEGRATION.md`.

## Provenance Status

**WORKING** where added: `field_observations.source_type` (migration 020),
`automated_animal_observations.source`, `integration_inbox.envelope.provenance`. Historical rows
predating these columns remain `NULL`/unknown rather than being retroactively assigned an invented
source.

## Marketplace Status

**WORKING** for listings, discovery, and orders. See `docs/MARKETPLACE_ARCHITECTURE.md`.

## Sell-From-Production Status

**WORKING.** Every listing is created from a real management area (`pen_id`) and optionally a
`production_cycle_id`; live-animal quantities are checked against actual recorded population at
creation and again at publish time by trigger.

## Nearby Marketplace Search Status

**WORKING** at country/region granularity via the `discover_livestock_listings` public-safe SQL
function (species/country/region filters). No radius/distance-based "nearby" search exists yet —
**PARTIALLY WORKING** relative to the brief's fuller filter list (distance, seller type, verified
seller).

## Orders / Enquiries Status

**WORKING.** Full `requested → accepted/rejected/cancelled → fulfilled` lifecycle, enforced by
trigger, with an immutable event audit trail (`marketplace_order_events`) and a `SECURITY DEFINER`
function (`request_livestock_order`) that lets a buyer create an order against another tenant's
listing without a blanket cross-tenant RLS opening.

## Payments Status

**NOT IMPLEMENTED.** No processor, no card data anywhere, no fake payment path. Design only:
`docs/MARKETPLACE_PAYMENTS_ARCHITECTURE.md`. Order fulfillment today is a seller attestation, not
a confirmed payment.

## Marketplace Privacy Status

**WORKING.** Exact farm coordinates/boundaries are never part of a listing row and are not
reachable through the public discovery function. Public location precision defaults to
state-level; district-level exposure is an explicit seller opt-in per listing.

## Dashboard / UX Simplification Status

**PARTIALLY WORKING.** Farm-level and portfolio-level views exist and are role/capability scoped
in places (owner/manager portfolio access, restricted farm access for staff). A full
progressive-disclosure pass across every screen (basic farmer vs. connected farm vs. large
organization navigation) was not verified end-to-end this session and should be treated as
**UNVERIFIED**, not confirmed complete.

## Authorization

**WORKING.** Every new table added this session (marketplace, integration, animal/observation
tables) uses `ENABLE/FORCE ROW LEVEL SECURITY`, tenant-scoped policies keyed off
`crest.organization_id`, and — where a workflow genuinely needs cross-tenant interaction (a buyer
ordering from a seller's listing) — a narrow `SECURITY DEFINER` function rather than a broadened
RLS policy. Evidence tables use `reject_evidence_mutation()` triggers to stay append-only.

## Migrations

**Before this session's commit:** 17 applied/tracked (per the prior checkpoint's "157 passed"
note referencing migration count 17). **After:** 20 (018 production marketplace, 019 integration
inbox, 020 location/evidence integrity), all new, none of the historical 001–017 modified.
`tests/database.test.ts` asserts an exact count of 20 and that reapplying migrations does not
change the schema.

## Tests Added

**Before:** 157 passed / 5 skipped (per the prior checkpoint). **After (this session, verified by
running the full suite):** 167 passed / 5 skipped, 19 files (1 skipped file). New coverage found
in `tests/marketplace-database.test.ts` (cross-tenant ownership/write denial, viewer-role denial,
plus per its full contents: sell-from-production, discovery filtering, order lifecycle, public-safe
projection) and `tests/integrations.test.ts` (Survey123 fixture normalization, WGS84-only rejection
of non-4326 geometry).

## Browser Journeys

**Before:** historical baseline noted as 11 journeys (not freshly run at that checkpoint either).
**After:** unchanged local Playwright suite (`tests/e2e/*.spec.ts`: auth, expansion, population,
restart, spatial, tasks — same six spec files as before). One new **staging-only** journey,
`tests/e2e-staging/golden.spec.ts`, was added by the prior session (requires hosted Postgres/
PostGIS/Storage — not run in this session). **No new local browser journeys were added this
session for multi-species onboarding, marketplace, or automated-observation flows** — this is a
real gap against the brief's "Browser Journeys" section and should be the next engineering
priority for anyone continuing this work. Local Playwright was **not re-executed** in this session
(time budget went to verifying the substantial backlog of uncommitted work and writing required
documentation instead); treat local E2E status as unverified-this-session, not failing.

## Security Findings

None discovered. Marketplace and integration code was read specifically for cross-tenant leakage
and RLS bypass and found to use `SECURITY DEFINER` functions narrowly and deliberately (documented
inline in the migrations themselves) rather than broadening table-level grants.

## Performance Findings

None assessed this session — no load testing was performed. `scripts/hosted-scale-sanity.ts`
exists (added by the prior session) but was not run here.

## Dependencies Added

None. This session and the prior uncommitted work added no new npm packages —
`git diff --cached -- package.json` shows only a new `test:e2e:staging` script entry, no new
dependency. `npm audit` reports 0 vulnerabilities.

## Working Features

Multi-species profiles and terminology; progressive (single-form) onboarding with optional
location/species/sensors; farm portfolio view; group and individual animal registries with
species gating; manual-first workflows (population, mortality, counts, tasks, cycles, economics,
photos); automated-observation domain with enforced human-verification gating before mortality
evidence; marketplace listing/discovery/order lifecycle with public-safe projection and location
privacy; integration inbox with HMAC verification and payload-hash idempotency; provenance columns
on new evidence.

## Partially Working Features

Progressive onboarding (single form, not a literal stepper); dashboard/UX progressive-disclosure
(exists in places, not verified everywhere); nearby marketplace search (country/region only, no
distance radius); marketplace UI (no listing photos, no buyer order-history screen).

## Architecture Ready

Local detection-position storage/bounds-validation (no calibration pipeline behind it); Survey123
adapter contract (no live bridge); Crest Track adapter contract (no live product to integrate
with); integration secret-naming convention (no secrets-manager integration).

## Experimental

Survey123/Crest Track as "connected integrations" — contract-tested only, never exercised against
a real external system.

## Not Implemented

Species behaviour-rule engine; any actual computer-vision/detection model; camera calibration;
walk-to-map continuous boundary capture; drop-pin-on-map; offline/sync client queue; edge gateway
service/firmware; payments (any provider); international/export marketplace metadata; marketplace
trust/verification badges; automatic promotion of an integration-inbox row into an operational
record.

## Known Bugs

None found during this session's verification pass (full test suite, typecheck, lint, build, and
targeted reading of the new migrations/services all passed/checked out clean). This is not a
substitute for a dedicated audit.

## Unverified Areas

Full dashboard progressive-disclosure behavior across every role/capability combination; local
Playwright E2E status (not re-run this session); staging E2E (`golden.spec.ts`, requires hosted
credentials not exercised here); the `automation_level` capability model's completeness beyond the
single field observed in tests; hosted-Postgres/RLS behavior beyond what the migrations declare
(not re-verified against the actual Supabase staging project this session — see
`docs/POSTGRESQL_STAGING_HANDOFF.md` for that project's known state).

## Production Blockers

Same as documented previously in `docs/PRE_PRODUCTION_AUDIT.md` / `docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md` (not re-audited this session) plus: no payment integration exists, so any real marketplace transaction currently settles entirely outside the product (a genuine gap if commerce is meant to go live).

## Decisions Future Engineers Must Preserve

1. Automated observations must never write to `population_events` directly — only an explicit
   verified-review + explicit mortality submission may.
2. Marketplace listings are immutable except for `status`; corrections withdraw and recreate.
3. Public marketplace discovery goes through `discover_livestock_listings`/
   `request_livestock_order` (`SECURITY DEFINER` functions), never a broadened RLS grant.
4. Integration idempotency is per `(source_id, external_event_id)` + payload hash; a changed
   payload on a reused id is an error, not a silent overwrite.
5. `local_position` on a detection must be bounded to the pen's own recorded layout and tagged
   `method: "external_approximation"` — never presented as survey-grade.
6. No historical migration may be edited; new numbered migrations only.

## Recommended Audit Areas

Species generalization beyond the six implemented; terminology consistency across every screen
(not just the ones read this session); cross-tenant isolation on the new marketplace/integration
tables under adversarial testing; whether `automation_level` is consistently read and enforced
everywhere it should gate UI; local Playwright and staging E2E actually passing (not just present);
the `integration_inbox` → operational-record promotion gap; dashboard progressive disclosure
end-to-end; production readiness items already tracked in `docs/PRE_PRODUCTION_AUDIT.md`.

## Exact Next Engineering Task

Add local Playwright E2E journeys for: (a) minimal manual-farmer setup skipping sensors/mapping,
(b) a multi-species farm showing different area/group terminology per species, (c) an automated
observation → task → worker verification → confirmed-or-rejected mortality flow using a clearly
labelled `SIMULATED AUTOMATED OBSERVATION` fixture kept out of any production data path, and
(d) a marketplace listing-to-order-to-fulfillment flow with no fake payment. This directly closes
the "Browser Journeys" gap called out above and is the most valuable single next step.

Handoff path: `docs/SONNET_PRODUCT_VISION_EXPANSION_HANDOFF.md` (this file).
