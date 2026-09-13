# Spatial Infrastructure Build Log

Checkpoints for the 2026-09-13 session that took Crest Livestock from "verified on real PostgreSQL"
to "real PostGIS + pen capture storage foundation." See `docs/SPATIAL_INFRASTRUCTURE_HANDOFF.md` for
the full final report.

## Checkpoint 1: Source control

Implemented: Git was not installed; downloaded/extracted a portable Git 2.55.0 build, initialized the
repository, committed the pre-existing verified baseline (207 files, no secrets staged), renamed the
branch to `main`.
Verified: `git log`, `git status --short` showed no `.env*` files staged (only `.env.example`).
Tests: N/A.
Blocker: none.
Next: none -- Git is now available for the rest of this session and future ones.

## Checkpoint 2: PostGIS enabled on real staging

Implemented: ran `CREATE EXTENSION IF NOT EXISTS postgis;` against the real Crest Livestock Supabase
project (ref `upllftxmmlrojewlptkv`) via the admin/migration connection.
Verified: `postgis_full_version()` returned `POSTGIS="3.3.7 ..." PGSQL="170" ...`; `pg_extension` row
confirmed `postgis 3.3.7` in the `public` schema; `geometry`/`geography` types present in `pg_type`.
Tests: ad hoc verification script (not committed) via the real admin connection.
Blocker: none.
Next: migration 010.

## Checkpoint 3: Migration 010 (with a real correctness detour)

Implemented: `db/migrations/010_postgis_spatial_foundation.sql` -- adds `geom geometry(Geometry,4326)`
to `farm_geo_features`, a trigger keeping it in sync from the jsonb `geometry` column, a GiST index,
and a backfill for pre-existing rows.
Detour (documented so it isn't silently lost): the first version of this migration used bare
`CREATE EXTENSION`/`CREATE FUNCTION` statements unconditionally, which broke local PGlite dev (no
postgis contrib module in this PGlite build) and would have broken every local test run. Rewrote it
to detect postgis availability and no-op cleanly otherwise, which required fixing a real bug in
`splitSql` (migration statement splitter): it only recognized bare `$$`, not named dollar-quote tags
like `$migration010$`, and its tag-matching regex additionally excluded digits, so `$migration010$`
never matched as a boundary at all -- Postgres correctly rejected the mis-split SQL with "unterminated
dollar-quoted string." Fixed both bugs, rolled back the first (already-applied) attempt on staging,
and re-applied the corrected version end-to-end for real, rather than patching the recorded checksum
to paper over a difference.
Verified: on staging -- `geom` column present, GiST index `geography_geom_gist` present, all 4
triggers enabled, 1/1 existing row backfilled with `geom` populated, migration re-run is a true no-op
(idempotent). On local PGlite -- migration applies as a clean no-op (`RAISE NOTICE`, no error), all 10
migrations apply, full local suite passes.
Tests: `tests/migrations.test.ts` (new, 3 tests, covers the splitSql fix); `tests/database.test.ts`
migration-count assertion updated 9 -> 10.
Blocker: none, but see the "Known limitation" note in the handoff doc about PGlite/postgis.

## Checkpoint 4: Spatial repository

Implemented: `GeographyService.extentOfFarm`, `.withinFarmBoundary`, `.nearestFeatures`,
`.countByType` in `src/server/geography.ts` -- real PostGIS SQL (`ST_Extent`, `ST_Contains`,
`ST_Distance`/`<->` on a `geography` cast) when `geom` exists, an equivalent JS fallback (bbox,
ray-casting point-in-polygon, haversine) when it does not. Callers get the same GeoJSON/plain-object
shapes either way; no page/component needs to know which path ran.
Verified: `tests/expansion-database.test.ts`'s new spatial test passes against local PGlite (JS
fallback path) AND against the real Supabase staging project with `TEST_DATABASE_URL` set (real
`ST_Extent`/`ST_Contains`/`ST_Distance` path) -- both runs green, same assertions, same answers.
Tests: 1 new test, 6 assertions, in `tests/expansion-database.test.ts`.
Blocker: none.

## Checkpoint 5: Pen capture storage (code-complete, unverified end-to-end)

Implemented: `src/domain/captures.ts` (allowlist/size/schema), `src/server/capture-storage.ts`
(`CaptureStorage` interface + `SupabaseCaptureStorage` REST adapter, no SDK dependency),
`src/server/captures.ts` (`CaptureService` -- authorization via the existing `evidence.write`
capability, server-derived object keys, request-ID idempotency to avoid the orphan-delete/overwrite
hazard a naive retry would cause), plus a minimal upload/gallery UI wired into the existing pen page.
Verified: full behavior against an in-memory fake `CaptureStorage` (upload, list, cross-tenant
isolation, pen-ownership check, path-traversal-shaped input rejected pre-storage, idempotent retry,
mismatched-retry rejection, size-limit/MIME-allowlist/future-date rejection).
NOT verified: the real `SupabaseCaptureStorage` adapter against an actual Supabase Storage bucket --
this session has no `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/bucket for the project. Do not claim
"storage works" beyond the fake-backed unit coverage until that real test is run.
Tests: `tests/captures.test.ts`, 7 tests.
Blocker: missing Supabase Storage credentials/bucket for this project (user-provisioning step).

## Checkpoint 6: CI

Implemented: swapped the CI Postgres service image from `postgres:16` to `postgis/postgis:16-3.4` so
CI's existing hosted-Postgres test step exercises migration 010's real PostGIS path (not just its
no-op skip path), plus an explicit `postgis_full_version()` sanity-check step after `db:migrate`.
Verified: NOT executed -- this repository has no git remote configured, so no CI run has ever
happened (this predates this session; see `no_git_repo` memory). The workflow YAML is otherwise
unchanged in structure.
Blocker: no remote configured. Flagged, not solved, per the mission's own instruction not to push
anywhere without explicit authorization.

## Checkpoint 7: Full suite + runtime-role test against real hosted staging

Implemented: nothing new -- pure verification of everything above against the real Supabase project
with `TEST_DATABASE_URL`/`RUNTIME_DATABASE_URL` set.
Verified: `npm test` -- 128 passed, 0 failed, 0 skipped (up from the 115-passed/9-migration baseline;
+13 for the new spatial, capture-storage and splitSql tests), ~11.6 minutes against the pooler.
`tests/runtime-role.test.ts` -- 5 passed (not skipped), confirming `crest_runtime` still cannot
bypass RLS/escalate after the migration 010 and capture-storage schema-adjacent changes. Local PGlite
suite also green (126 passed) throughout, confirming the no-op skip path never regressed local dev.
Blocker: none.

## Checkpoint 8: MapLibre / PlayCanvas decision (documentation only, no code)

Decision: REFERENCE ONLY for MapLibre, REJECT FOR NOW for PlayCanvas -- unchanged from the prior
session's evaluation in `docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md` (MapLibre v6.9.0 BSD-3-Clause,
PlayCanvas v2.22.2 MIT; versions/licenses carried forward from that prior check, not independently
re-verified this session since no map-rendering work happened here). This session's spatial work was
entirely backend (PostGIS + `GeographyService`'s new repository methods); no UI consumed it beyond
the existing SVG farm map and pen viewer, so there is still no concrete navigable-map requirement
that would justify adopting a ~205KB+ WebGL dependency. The existing 2D SVG viewer remains the
supported field path per the mission's own instruction not to replace it speculatively.
Blocker: none -- this is a scope decision, not a blocker.

