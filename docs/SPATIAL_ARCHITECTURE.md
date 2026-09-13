# Spatial Architecture: Current State and PostGIS Path

## Current state (implemented, migration 008)

`farm_geo_features` stores GeoJSON directly in a `geometry jsonb` column (not a PostGIS geometry
type): Point/LineString/single-ring Polygon, `srid` locked to 4326 (WGS84), ring closure and
vertex-count (<=500) and payload-size (<=100KB) enforced in both Zod (`src/domain/geography.ts`)
and the `validate_farm_geography` trigger, plus provenance (`source`, `acquired_at`,
`capture_method`, optional `accuracy_m`) and immutability.
`pen_layouts`/`sensor_placements` (migration 007) are a *separate*, intentionally non-geographic
system: local pen-relative metres (`local_x`/`local_y`/`local_z`), never mixed with farm-level WGS84
degrees. The 2D SVG viewer (`pen-viewer.tsx`) and the farm map (`/farms/[id]/map`) both consume
plain GeoJSON/coordinate data through `GeographyService`/`LivestockService`, never raw SQL from a
page component.

This was a deliberate choice documented in `docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md`: keep geometry
as portable JSON behind a service boundary so PostGIS can be adopted later with zero UI rewrite and
no forced schema migration until a real PostGIS-capable server exists to test against. That day has
not arrived yet (see `docs/POSTGRESQL_STAGING_HANDOFF.md`).

## Why not PostGIS yet

PostGIS needs a real PostgreSQL server with the extension installed to test against -- geometry
validity, SRID handling, and GiST index behavior are exactly the kind of thing that must be proven
against a real server, not assumed. No hosted server existed when this was written. `.env.example`'s
`POSTGIS_ENABLED` flag and this document exist so the next engineer with real credentials can follow
a concrete plan instead of inventing one under time pressure.

## Migration plan (do this, in order, only once a real PostgreSQL/Supabase server exists)

1. `create extension if not exists postgis;` -- run manually against staging first, confirm with
   `select postgis_full_version();`, and confirm Supabase permits it before writing a migration
   that assumes it. Record the result in `docs/POSTGRESQL_STAGING_HANDOFF.md`.
2. Add **`db/migrations/010_postgis_spatial_foundation.sql`** -- a new migration, never a change to
   001-009. Proposed shape (adjust exact column/type choices only after step 1 confirms the server's
   PostGIS version):
   - Add a nullable `geom geometry(Geometry, 4326)` column to `farm_geo_features` alongside the
     existing `geometry jsonb` column -- do not drop or rename the JSON column (this repository's
     immutability trigger and RLS policies already reference the table; a rename would require
     touching them). The JSON stays the source of truth for the UI/API layer; `geom` is a
     PostGIS-queryable projection derived from it.
   - Populate `geom` from existing rows with
     `ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326)`, wrapped in `ST_MakeValid` if any legacy
     row fails a strict parse (there should be none, given migration 008's trigger already validates
     ring closure/WGS84 ranges, but do not assume it without checking).
   - A trigger (`BEFORE INSERT OR UPDATE`) keeps `geom` in sync with the `geometry` jsonb column
     going forward, so writers never have to know PostGIS exists -- the existing
     `GeographyService`/Zod validation path is unchanged.
   - `CREATE INDEX ... USING GIST (geom)`.
   - Extend the existing shape-validation trigger (or add a new one) to also assert
     `ST_IsValid(geom)` and reject degenerate geometry PostGIS itself would reject but the current
     JSON-only trigger might miss.
   - Grants: `crest_app` needs `SELECT` on the new column exactly like the existing ones; no new
     capability is needed since this is additive to an already-RLS'd, already-capability-gated table.
   - Preserve every provenance column (`source`, `acquired_at`, `capture_method`, `accuracy_m`,
     `created_by_user_id`) unchanged -- PostGIS adoption must not discard evidence.
3. Verify: valid-geometry check, SRID=4326 assertion, geometry-type match against the existing
   `feature_type`/`geometry->>'type'` values, and that tenant/farm/zone/pen ownership checks are
   unaffected (they are unrelated to the geometry column). Do not conflate geographic degrees with metres anywhere in a
   query or comment -- `ST_Distance` on a `geometry(..., 4326)` column returns degrees, not metres;
   use `geography` casts (`geom::geography`) explicitly wherever a real distance/area calculation is
   needed, and label it as such in the UI.

## Service adapter boundary (Phase 10)

Introduce a narrow `SpatialRepository`-shaped boundary inside `src/server/geography.ts` (extending
the existing `GeographyService`, not replacing it) with methods like `withinFarmBoundary(farmId,
featureType?)`, `nearestFeatures(point, farmId, limit)`, `extentOfFarm(farmId)`, `countByType(farmId)`.
Each method's implementation queries `geom` with PostGIS functions internally but returns the same
plain GeoJSON/JS shapes the UI already consumes -- callers (pages, other services) must not know or
care whether the answer came from `ST_Contains` on `geom` or a JS-side computation over `geojson`.
This is what lets PostGIS land without touching `pen-viewer.tsx`, `/farms/[id]/map`, or any Zod
schema. Do not build this file until step 2's migration is live and testable -- an untestable
abstraction is worse than none.

## Candidate real queries (Phase 11) -- pick only what the product actually uses

- Features within a farm boundary polygon (`ST_Contains`/`ST_Within`) -- powers a future "what
  infrastructure is inside this paddock" view.
- Nearby infrastructure to a point (`ST_DWithin` on the `geography` cast, with an explicit metre
  radius) -- powers a future "sensors near this feature" lookup, distinct from the existing local
  pen-coordinate placement system.
- Geometry extent per farm (`ST_Extent`) -- powers map auto-fit instead of the current independent
  per-axis SVG fitting (`docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md`'s "Known Bugs" already flags the
  current fitting as indicative, not survey-accurate).
- Feature count by type per farm -- a simple `GROUP BY`, no PostGIS function needed; do not add
  spatial machinery where a plain aggregate suffices.

Do not add spatial analytics beyond what a real screen will use just to demonstrate PostGIS is
installed.

## Map renderer (Phase 12) -- deferred until the backend above is stable

The current 2D SVG viewer and farm-map overview are the supported field path and must not be
replaced speculatively. MapLibre (BSD-3-Clause, evaluated and rejected-for-now in
`docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md`) remains the only real candidate if/when a genuine
navigable-map need appears; it would consume the `SpatialRepository`/GeoJSON API above, never query
PostgreSQL directly from the browser or from client-side code. Do not start this before the PostGIS
foundation (steps 1-3) is verified against a real server.

## What NOT to do

- Do not modify migrations 001-009 to add PostGIS.
- Do not drop or stop writing the `geometry` jsonb column once `geom` exists -- it remains the
  portable, provider-independent source of truth.
- Do not fake PostGIS verification. If no PostGIS-capable server is available, say so plainly
  (`docs/POSTGRESQL_STAGING_HANDOFF.md`'s "PostGIS" section must say "not available/not tested", not
  imply it was checked).
- Do not treat WGS84 degrees as metres anywhere, including in comments, variable names, or UI copy.
