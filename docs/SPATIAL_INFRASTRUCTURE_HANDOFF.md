# Crest Livestock Spatial Infrastructure Handoff

Session date: 2026-09-13. Continues directly from `docs/POSTGRESQL_STAGING_HANDOFF.md` (real
Supabase staging verification). See `docs/SPATIAL_INFRASTRUCTURE_BUILD_LOG.md` for the checkpoint-
by-checkpoint account this doc summarizes.

## Starting State

No git repository. 9 migrations verified against real Supabase Postgres 17.6 staging (ref
`upllftxmmlrojewlptkv`). 115 tests passing (PGlite and hosted). `farm_geo_features` stored GeoJSON in
a `jsonb` column only -- PostGIS never installed or tested. `pen_captures` table existed with no
upload path, no storage adapter, no UI.

## Git / Source Control

**Done.** Git was not installed; downloaded and extracted a portable Git 2.55.0 build (no admin
rights needed), added it to `PATH`. Initialized the repository, verified no secrets would be staged
(`.env*` correctly excluded by the pre-existing `.gitignore`; only `.env.example` tracked), committed
the pre-existing verified baseline as one commit, renamed the branch to `main`, then committed this
session's spatial/capture work as a second commit. Two commits total, no remote configured (no
GitHub URL was given, and none should be invented). **Nothing has been pushed anywhere.**

## PostGIS

**Enabled and verified for real** against the dedicated Crest Livestock Supabase staging project
(ref `upllftxmmlrojewlptkv`, `eu-west-1`), via the admin/migration connection, not a claim from
documentation. `postgis_full_version()` returned:

```
POSTGIS="3.3.7 a0c7967" [EXTENSION] PGSQL="170" GEOS="3.14.1-CAPI-1.20.5" PROJ="9.7.1" LIBXML="2.15.1" LIBJSON="0.18" LIBPROTOBUF="1.5.2" WAGYU="0.5.0 (Internal)"
```

Extension confirmed in `pg_extension` (schema `public`), `geometry`/`geography` types confirmed
present in `pg_type`.

**Known limitation, disclosed rather than hidden:** the local PGlite driver used for fast local
dev/tests (`DATABASE_DRIVER=pglite`) does **not** bundle PostGIS in this installed build
(`@electric-sql/pglite@0.5.8` -- no `postgis.cjs` under its `dist/contrib`). Migration 010 detects
this (`pg_available_extensions`) and no-ops cleanly there rather than failing local dev; the
`geometry` jsonb column remains the only representation on PGlite. This is the intended dual-
representation design from `docs/SPATIAL_ARCHITECTURE.md`, not a workaround grafted on afterward.

## Migration 010+

`db/migrations/010_postgis_spatial_foundation.sql` is the only new migration. 001-009 untouched.
Adds, conditionally (skipped entirely if `postgis` is unavailable):

- `farm_geo_features.geom geometry(Geometry,4326)`, nullable, alongside the existing `geometry`
  jsonb column (never dropped -- it remains the portable source of truth).
- A `BEFORE INSERT` trigger (`geometry_postgis_sync`) deriving `geom` from `geometry` and rejecting
  anything `ST_IsValid` or a Point/LineString/Polygon type check would reject.
- A one-time backfill of pre-existing rows (append-only immutability trigger briefly, safely
  suspended for this single controlled migration transaction only -- never for application code).
  Malformed legacy geometry would be quarantined (left `geom=NULL`, logged via `RAISE WARNING`,
  original jsonb evidence untouched) rather than silently "fixed"; none existed to quarantine on this
  project (1/1 row backfilled cleanly).
- `CREATE INDEX geography_geom_gist ... USING GIST(geom)`.

No new migration was needed for pen capture storage -- `pen_captures.file_reference` (migration 007)
already fits a storage object key as a plain string.

**Infrastructure fix along the way:** `src/server/migrations.ts`'s statement splitter only recognized
bare `$$`, and its tag regex excluded digits, so a migration using a named tag like `$migration010$`
(needed to safely nest a `CREATE FUNCTION ... AS $$ ... $$` inside a conditional `DO` block) was
silently mis-split and rejected by Postgres. Fixed to support arbitrary named dollar-quote tags
matching real Postgres semantics; covered by `tests/migrations.test.ts` (3 new tests). This is an
infrastructure fix, not a migrations-001-009 change.

## Spatial Repository

`GeographyService` (`src/server/geography.ts`) gained a small, product-driven surface -- not a
generic GIS API:

- `extentOfFarm(farmId)` -- bounding box for map auto-fit.
- `withinFarmBoundary(farmId, point)` -- real spatial containment against `farm_boundary`/
  `zone_boundary` polygons (proves containment only, never cadastral/legal ownership).
- `nearestFeatures(farmId, point, limit)` -- distance-ranked non-boundary infrastructure.
- `countByType(farmId)` -- plain `GROUP BY`, identical on every driver, no spatial machinery.

Each method uses real PostGIS SQL (`ST_Extent`, `ST_Contains`, `ST_Distance`/`<->` on a `geography`
cast) when `geom` exists, checked per-call via a cheap `information_schema.columns` lookup, and an
equivalent JS fallback (bbox reduction, ray-casting point-in-polygon, haversine) when it does not --
same answers, same WGS84-degree units, never conflated with the separate local pen-metre system.
Callers (pages, other services) receive the same plain GeoJSON/JS shapes either way and never touch
PostGIS SQL directly, matching the boundary this session was asked to build: `Database/PostGIS ->
spatial service -> GeoJSON DTO -> UI`, never `UI -> raw PostGIS SQL`.

## Spatial Queries

Implemented exactly the four candidates `docs/SPATIAL_ARCHITECTURE.md` proposed (extent, containment,
nearest, count-by-type) -- no speculative additions. All four verified against **both** PGlite (JS
fallback) and the real Supabase staging project with PostGIS (`TEST_DATABASE_URL` set) in the same
test (`tests/expansion-database.test.ts`), same assertions passing both ways.

## MapLibre

**REFERENCE ONLY** (unchanged decision from the prior session). Version/license carried forward from
`docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md` (MapLibre GL JS v6.9.0, BSD-3-Clause) -- not independently
re-checked this session, since no map-rendering work happened here to justify re-verifying it. This
session's spatial work was entirely backend (PostGIS + the `GeographyService` methods above); nothing
in the UI consumed it beyond the existing SVG farm map and pen viewer, so there is still no concrete
navigable-map requirement to justify adopting a WebGL dependency. Not installed.

## Farm Map

**Unchanged this session.** The existing fitted-SVG `/farms/[id]/map` overview remains the supported
field path, per the explicit instruction not to replace it speculatively before a real map-rendering
need exists. It does not yet consume `extentOfFarm`/`nearestFeatures` -- that wiring is a reasonable
next step (see "Best Next Engineering Task") but was not done this session to keep scope honest.

## Pen Capture Storage

**Code-complete, unit-tested against a fake backend, NOT verified end-to-end against a real
provider.** Built exactly the design in `docs/PEN_CAPTURE_STORAGE.md`:

- `src/domain/captures.ts` -- JPEG/PNG/WebP allowlist, 15MB cap, `photo`/`panorama` only (
  `guided_sequence`/`reconstructed_model` stay schema-ready, unbuilt).
- `src/server/capture-storage.ts` -- `CaptureStorage` interface + `SupabaseCaptureStorage`, a plain
  `fetch`-based adapter against the Supabase Storage REST API (no SDK dependency added). Object keys
  are always server-derived (`organizationId/penId/captureId.ext`), never browser-supplied.
- `src/server/captures.ts` -- `CaptureService`, gated on the existing `evidence.write` capability
  (no ad hoc role check introduced). Re-verifies organization membership before minting a view URL.
  Request-ID idempotent (same pattern as `SensorService.ingest`): a retried upload with identical
  content is a no-op; a retried id with different content is rejected. This idempotency was added
  after discovering during testing that a naive "delete on insert failure" orphan-cleanup path would
  have deleted a still-referenced object on a duplicate-id retry, since object keys are deterministic
  from the capture id -- see the build log for detail.
- A minimal upload/view UI wired into the existing pen page (`capture-actions.ts`,
  `capture-gallery.tsx`), gated on the same capability.

**Why unverified end-to-end:** this session has no `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/bucket
for the Crest Livestock Supabase project's Storage API (only its Postgres credentials exist in
`.env.staging.local`), and this project is not reachable via this session's Supabase MCP connection
(only two unrelated projects are). Per the "no fake claims" instruction: **do not treat this as "pen
capture upload works."** All behavior *except the real network call to Supabase Storage* is proven
(`tests/captures.test.ts`, 7 tests, against an in-memory fake `CaptureStorage`): authorization,
tenant isolation, cross-tenant pen rejection, path-traversal-shaped input rejection, idempotent
retry, mismatched-retry rejection, size/MIME/future-date validation.

## Capture Permissions

Upload and list both go through `evidence.write` (owner/manager/supervisor/field_worker -- excludes
viewer), matching the doc's suggested matrix exactly, via the existing capability model. No new
capability was added.

## Phone Capture UX

`<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment">` -- hints the
rear camera on phones that support the `capture` attribute; falls back to a normal file picker
everywhere else (this is a native HTML attribute with graceful degradation, not a JS feature-check
that could itself fail). Not tested on a real phone this session (no device available) -- flagged as
unverified UX, not claimed as proven mobile behavior.

## Pen Photo + Sensor Workflow

Partially connected: pen photographs now live on the same pen page as the existing sensor-location
viewer (`/pens/[id]/location`) and pen evidence page, so a worker can reach both from one pen. The
deeper "alerting sensor -> highlighted X/Y/Z -> open relevant photo" cross-linking described in the
mission was **not** built this session (it would need a UI change connecting a specific sensor
placement to a specific capture, which the current schema has no relationship for) -- flagged as a
real gap, not silently dropped.

## PlayCanvas Decision

**REJECT FOR NOW** (unchanged). Version/license carried forward from the prior session (PlayCanvas
engine v2.22.2, MIT) -- not re-verified this session. No 3D work was in scope for this session's
mission text either (explicitly deferred to "after core phases are complete"), and pen capture
storage -- the thing PlayCanvas would eventually visualize -- was only built this session, unverified
end-to-end. Revisit only after real photos exist and a genuine 3D/viewer need is identified.

## Sensor Scale Test

**Not attempted this session.** Deferred in favor of finishing PostGIS + capture storage for real
within the session's scope. Flagged as open, not silently skipped -- see "Best Next Engineering
Task."

## Query Performance

Ran real `EXPLAIN (ANALYZE, BUFFERS)` against the hosted staging project (not estimated, not
PGlite) on: sensor latest-reading (nested-loop + index scan, sub-millisecond), `farm_geo_features`
extent and nearest-feature queries (both currently `Seq Scan`, not the GiST index), and the tasks
list query (index scan on `tasks_management`, sub-millisecond).

**Honest finding:** the `farm_geo_features` GiST index (`geography_geom_gist`) is **not** being used
yet -- the planner correctly chose a sequential scan because the table has only ~9-10 rows total
across all test fixtures created this session and prior sessions. This is expected, correct planner
behavior at this scale, not evidence the index is broken; it will engage once real row counts
justify it. Do not read this as "the spatial index doesn't work" -- re-run `EXPLAIN ANALYZE` once a
farm has hundreds+ of geo features to confirm the index actually gets chosen then.

## Backup / Restore

**Not attempted this session.** No Supabase backup/PITR capability check or restore rehearsal was
performed. This is a real, disclosed gap for a project whose staging database now holds accumulated
test data across multiple sessions -- flagged as a priority for whoever picks this up next, not
silently skipped.

## Auth Hardening

**Not attempted this session.** No login throttling, password-reset architecture, or invite-flow
change was made. `docs/POSTGRESQL_STAGING_HANDOFF.md`/prior sessions' auth decisions (custom HMAC
session auth, no Supabase Auth -- see the `auth_architecture_decision` memory) stand unchanged.

## Observability

**Not attempted this session.** No structured logging, request-ID correlation, or health-check
additions were made beyond what already existed (`/api/health`). Flagged as open.

## CI

Updated `.github/workflows/foundation.yml`'s Postgres service image from `postgres:16` to
`postgis/postgis:16-3.4` so the existing hosted-Postgres CI step would exercise migration 010's real
PostGIS path, plus an explicit `postgis_full_version()` sanity-check step. **Not executed** -- this
repository still has no git remote configured, so CI has never run (predates this session). The
workflow file itself was not otherwise restructured.

## Hosted Browser Test

**Not attempted this session.** Playwright still targets local PGlite only; no hosted-DB E2E
configuration was added. This was explicitly lower priority than PostGIS/capture-storage in the
mission text's own phase ordering, and was not reached within this session's scope.

## Security Review

Focused, not exhaustive. Verified for real against the hosted staging project: cross-tenant geometry
access (`GeographyService.list`/spatial methods return empty for a non-owning organization),
cross-tenant capture access and forged capture IDs (`resolveViewUrl`/`list` scoped by organization),
path-traversal-shaped `penId` rejected before reaching storage, oversized/malformed geometry rejected
(pre-existing Zod + trigger + new PostGIS `ST_IsValid` check), MIME-type allowlist and file-size cap
enforced server-side (never trusting the provider's own limit as the only check). **Not attempted:**
revoked-user storage access, field-worker permission-boundary adversarial tests beyond the existing
capability matrix, unsigned/public object access (cannot test without a real bucket). See "Unverified
Areas" below.

## Dependencies Added

**None.** No new runtime or dev dependency was installed this session -- PostGIS is a database
extension (not an npm package), and `SupabaseCaptureStorage` uses Node's built-in `fetch` rather than
`@supabase/storage-js` or the full `@supabase/supabase-js` SDK, deliberately, to avoid adding a
dependency this repository has consistently avoided (see the `auth_architecture_decision` memory: the
Supabase JS SDK was already declined once for auth; the same "plain driver over SDK" preference was
extended here for storage).

## Tests Before / After

Before: 115 passed (PGlite and hosted), 9 migrations, 10 browser journeys (Playwright, unchanged/not
touched this session).
After: **128 passed, 0 failed, 0 skipped** against real hosted Supabase staging (`TEST_DATABASE_URL`
+ `RUNTIME_DATABASE_URL` set: full suite + the 5 dedicated runtime-role adversarial tests, ~11.6
minutes against the pooler); **126 passed** locally against PGlite (5 skipped -- the runtime-role
test cleanly skips without `RUNTIME_DATABASE_URL`, as designed). 13 new tests: 3 for the migration
splitter fix, 1 (6 assertions) for the spatial repository, 7 for capture storage, plus 1 existing
assertion updated (migration count 9 -> 10) for the same reason.

## Migrations Before / After

Before: 9 (`001_foundation.sql` .. `009_expansion_integrity_hardening.sql`).
After: 10 -- `010_postgis_spatial_foundation.sql` added, 001-009 untouched.

## Known Bugs

- The `farm_geo_features` composite/GiST indexing strategy has not been tested at any meaningful
  scale (see "Query Performance" above) -- not a bug per se, but unverified at scale.
- The pen-photo <-> sensor-alert cross-linking described in the mission ("worker opens alerting
  sensor -> sees photo") has no schema relationship yet; flagged under "Pen Photo + Sensor Workflow."

## Unverified Areas

- `SupabaseCaptureStorage` against a real Supabase Storage bucket (no credentials this session).
- Mobile camera-capture UX on a real device.
- Sensor telemetry at scale (thousands-tens of thousands of readings).
- Backup/restore/PITR for the staging project.
- Hosted-DB Playwright E2E.
- CI actually running (no remote).
- Broader adversarial security pass (revoked-user storage access, deeper field-worker boundary
  tests, unsigned/public object access).

## Production Blockers

1. No git remote -- CI has still never executed a single run, on any commit, ever.
2. Pen capture storage has no real provider credentials -- the upload UI exists but will throw a
   clear `StorageConfigError` in production until `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/
   `PEN_CAPTURE_BUCKET` are provisioned and a private bucket is created.
3. No backup/restore rehearsal has ever been performed against the staging project, which now holds
   real accumulated schema history and (disposable, clearly-tagged) test data.
4. No auth hardening (rate limiting, password reset, invite-flow email) -- unchanged from before this
   session, still open.
5. No observability/structured logging beyond the existing health check.

## Best Next Engineering Task

Provision Supabase Storage for this project (bucket, service-role key) and run the real end-to-end
capture upload test this session could not: a real `SupabaseCaptureStorage.upload`/`resolveViewUrl`
round trip against the actual bucket, then wire `extentOfFarm`/`nearestFeatures` into the existing
`/farms/[id]/map` page so the new spatial repository methods have a real UI consumer instead of only
test coverage. Both are small, testable, high-value increments that build directly on what this
session verified, rather than opening a new large surface (MapLibre, PlayCanvas, auth hardening) with
still-unverified foundations underneath it.

## Decisions Future Engineers Must Preserve

- Do not drop or stop writing `farm_geo_features.geometry` (jsonb) -- it is the portable source of
  truth; `geom` is a derived projection, never the other way around.
- Do not make migration 010 (or any future migration) unconditionally require `postgis` -- local
  PGlite dev has no PostGIS support in the currently installed version, and breaking local dev/tests
  is not an acceptable tradeoff for a nicer migration file.
- Do not add `@supabase/supabase-js` or any Supabase SDK -- this project has twice now (auth, then
  storage) deliberately used plain drivers (`pg`, `fetch`) instead, and that pattern should continue
  unless explicitly revisited with the user.
- Do not treat spatial containment (`withinFarmBoundary`) as legal/cadastral proof of ownership --
  it is a geometric fact only.
- Do not convert local pen X/Y/Z metres into fake latitude/longitude, or vice versa -- they remain
  two deliberately separate coordinate systems.
- Do not claim "storage works" until a real Supabase Storage round trip has actually been run; the
  current implementation is code-complete and fake-backend-tested only.
