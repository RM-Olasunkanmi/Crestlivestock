# Storage and Spatial UI Handoff

Session date: 2026-09-13. Continues directly from `docs/SPATIAL_INFRASTRUCTURE_HANDOFF.md`. Mission:
close the gap between the working spatial backend and actual user-facing spatial operations
(real storage verification, pen capture UX, sensor-photo linkage, PostGIS-backed map, scale/perf
evidence, Git/CI, backup/restore, security, auth hardening).

## Starting State

Per `docs/SPATIAL_INFRASTRUCTURE_HANDOFF.md`: real Supabase staging with PostGIS 3.3.7, migrations
001-010, 128 hosted tests / 126 local passing, a git repo on `main` with two commits and no remote,
pen capture storage code-complete but never verified against a real provider (no
`SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/bucket), the farm map not yet consuming the new
`GeographyService` spatial methods, and no relationship between sensors and pen photographs.

## Supabase Storage

**Still not verified against a real bucket.** No `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, or
`PEN_CAPTURE_BUCKET` exist in `.env.local`/`.env.staging.local`, and the Crest Livestock Supabase
project (ref `upllftxmmlrojewlptkv`) is still not reachable through this session's Supabase MCP
connection -- confirmed by `list_projects` returning only two unrelated projects, checked twice
(start and end of session), including once after the user said they would grant access. Granting
MCP project access happens in the user's own connector settings outside this session; there is no
way for this session to detect or trigger it beyond periodically re-listing.

**What was verified instead, honestly, without a real bucket:** a new local fake Supabase Storage
HTTP server (`scripts/fake-storage-server.ts`) implementing the exact REST endpoints
`SupabaseCaptureStorage` calls (`POST /storage/v1/object/:bucket/*key`,
`POST /storage/v1/object/sign/:bucket/*key`, `GET` on the signed path, `DELETE`). This closed a real
gap that predates this session: `tests/captures.test.ts` only ever exercised a completely separate
in-process fake `CaptureStorage` implementation, so the actual `fetch`-based HTTP adapter in
`src/server/capture-storage.ts` had never executed, not even against a fake, until this session's
`tests/e2e/spatial.spec.ts` ran against it through `scripts/e2e-server.ts`. This proves the adapter's
request shape (method, headers, URL construction, JSON response parsing) is correct. **It does not
prove Supabase's real Storage API behaves identically** -- do not read this as "storage verified."

## Bucket Configuration

**Not created.** No authorized path exists this session to create it (no direct Storage credentials,
no MCP reach to the project). Exact steps for whoever has dashboard/API access to the
`upllftxmmlrojewlptkv` project:

1. Supabase Dashboard -> Storage -> New bucket. Name it (e.g. `pen-captures`). **Leave "Public
   bucket" unchecked** -- it must stay private; the application never assumes or requests public
   access.
2. Project Settings -> API -> copy the Project URL and the `service_role` secret key (never the
   `anon`/publishable key -- uploads and signed URLs must go through the service role, matching
   `SupabaseCaptureStorage`'s existing design).
3. Set in `.env.staging.local` (gitignored, not printed here): `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `PEN_CAPTURE_BUCKET` (the bucket name from step 1).
4. Re-run the real round-trip verification described in `docs/PEN_CAPTURE_STORAGE.md` and the
   adversarial list below against the real bucket, not the fake server.

## Real Upload Test

Not run against a real bucket (blocked as above). Run against the local fake storage server via
`tests/e2e/spatial.spec.ts` (upload -> gallery display -> sensor placement reference -> signed-URL
fetch -> worker views it). `npm run test:e2e` passes this test as part of the 11-journey suite.

## Capture Security

Unchanged from the prior session's design, still holds: server-derived object keys
(`organizationId/penId/captureId.ext`, never browser-supplied), private bucket only, `resolveViewUrl`
re-verifies organization membership before minting a URL, MIME allowlist and 15MB cap enforced
server-side before any provider call, path-traversal-shaped `penId` rejected by `z.uuid()` before
reaching storage. **Newly proven this session** (via the fake storage server, not a real bucket):
signed URLs expire (300s, matches `SupabaseCaptureStorage.resolveViewUrl`'s `expiresIn: 300`); the
sensor-placement reference photo cross-tenant/cross-pen tests below. **Still not tested against a
real bucket:** revoked-user storage access, unsigned/public object access, a genuinely forged storage
path against Supabase's actual API (only against the fake).

## Sensor Photo Association

**Implemented.** Migration 011 adds `sensor_placements.reference_capture_id` (nullable), with a
composite foreign key against `pen_captures(organization_id,pen_id,capture_id)` -- not just
`capture_id` -- so a placement can only reference a capture from its *own* pen and tenant, enforced
at the database level even if an application check were ever bypassed. `SensorService.place()` also
checks this up front for a clear `DomainError` instead of a raw FK violation. A capture is optional
supporting evidence; every sensor placement still works with no reference photo. Verified for real:
- `tests/expansion-database.test.ts` -- a placement can reference a capture from the same pen; a
  placement with no reference photo still succeeds; a capture from a *different pen in the same
  organization* is rejected; a capture that exists only in a *different organization* is rejected.
  All four assertions pass against local PGlite.
- Migration 011 applied and this exact schema (`reference_capture_id` present, FK enforced) confirmed
  against the real hosted Supabase staging project.

UI: the pen location page's "Record device location" form gained a "Reference photo (optional)"
picker (listing that pen's captures by viewpoint/date). The sensor detail page (`/environment/[id]`)
now shows health, X/Y/Z, location label, landmark description, and an "Open pen location" /
"View reference photo" link when a placement and reference photo exist. The pen location viewer's
active-marker card gained the same "View reference photo" link. This is the "worker opens an
alerting sensor -> sees a photo of where it is" workflow the spatial infrastructure handoff flagged
as a real, disclosed gap; it is now closed.

## Pen Workflow

Unchanged from the prior session (already code-complete): pen -> Add Capture -> choose file (camera
via `capture="environment"` on supporting phones, normal file picker fallback) -> select type
(photo/panorama) -> viewpoint + optional notes -> upload -> see the result in the gallery. This
session added: **lazy-loaded thumbnails** (`loading="lazy"`, capped `maxHeight`, not a giant
unoptimized grid) and **captured-by attribution** (`pen_captures` join to `users.email`, shown per
capture). No image-processing service was added (per the mission's explicit "what NOT to build").

## Farm Map Integration

**Done.** `/farms/[id]/map` now consumes the spatial repository instead of recomputing its own bbox:
- `extentOfFarm` drives the SVG viewport fit (falls back to a default viewport only when there are no
  features yet).
- `countByType` renders a small "By type: ..." summary line.
- `nearestFeatures` is exposed via a "Show nearest infrastructure" link on every non-boundary
  feature card; clicking it (`?near=<id>`) renders a ranked list of the nearest other infrastructure
  features with real distances (PostGIS `geography` cast when available, haversine fallback
  otherwise -- same code path `GeographyService` already used, now with a real UI consumer).

The SVG map itself was **not** replaced -- see the MapLibre decision below.

## MapLibre Decision

**Still REFERENCE ONLY, unchanged.** Re-asked the question this session's mission explicitly poses
("do users need continuous pan/zoom, basemap context, many features, layer toggling, field
navigation, geometry editing?") now that the map actually consumes real spatial data: the answer is
still no. Feature volumes per farm remain small (single digits to low tens in every test fixture and
in the real staging project), there is no basemap/imagery requirement, and the newly-added
nearest-feature lookup is served by a link + list, not by requiring continuous pan/zoom. Not
installed; not re-benchmarked (no map-rendering work happened to justify re-verifying version/license
beyond what `docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md` already recorded).

## Spatial Editing

**Not built this session.** The existing "Record geographic evidence" form (GeoJSON textarea, Zod ->
service -> PostGIS-derived `geom`) was already the spatial feature entry path from prior sessions and
was left unchanged -- it already satisfies the mission's "UI -> Zod -> service -> GeoJSON -> PostGIS"
provenance requirement (`source`, `capture_method`, `acquired_at`, `accuracy_m`, actor). No new
drawing/digitizing UI was added; not justified by any concrete gap raised this session.

## Telemetry Scale Test

**Not attempted this session.** Deferred in favor of finishing the higher-priority phases explicitly
ordered first in the mission (storage verification attempt, capture UX, sensor-photo linkage, map
integration, security, auth hardening). Flagged as open, not silently skipped.

## PostGIS Performance

**Not re-profiled this session.** The prior session's `EXPLAIN (ANALYZE, BUFFERS)` finding stands:
`farm_geo_features`'s GiST index is not yet selected by the planner because the table has only a
handful of rows across all test fixtures; this is correct planner behavior at this scale, not a
defect. Re-run once a farm has hundreds+ of real geo features.

## Git

**Local repository unchanged in remote status: still no remote configured.** This session added one
commit (`4fdfcbb`) on top of the prior session's two, containing every change described in this
document. `git status --short` is clean (nothing uncommitted); no `.env*` file is tracked (verified
via `git status`/`.gitignore` before every commit this session, matching the prior session's
practice). **Exact next step for the user:** create an empty GitHub repository (no README/license/
gitignore, to avoid an unrelated merge) and give me its URL (e.g.
`https://github.com/<org>/<repo>.git`) -- I will add it as `origin` and push `main`, nothing more,
after your confirmation. No URL was invented or guessed this session.

## CI

`.github/workflows/foundation.yml` is unchanged this session (already updated to
`postgis/postgis:16-3.4` by the prior session). **Still never executed** -- no remote exists to
trigger it. Once a remote is added and pushed, the first push will be the first real CI run this
repository has ever had; watch it closely rather than assuming the YAML is correct just because it
parses.

## Backup / Restore

**Not verified; documented only, per the mission's own fallback instruction.** No `pg_dump`/
`pg_restore` binary is available in this environment (`where.exe pg_dump` found nothing), and this
session has no Supabase dashboard/API access to the `upllftxmmlrojewlptkv` project to inspect its
actual backup/PITR plan tier. **UNVERIFIED** exact procedure for whoever has that access:

```sh
# Dump (schema + data), using the admin/migration pooler connection string from .env.staging.local:
pg_dump "$MIGRATION_DATABASE_URL" --format=custom --file=crest-livestock-$(date +%Y%m%d).dump

# Restore rehearsal -- always into a *separate, disposable* Supabase project/database, never the
# original, and never production:
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname="$SEPARATE_DISPOSABLE_PROJECT_MIGRATION_DATABASE_URL" \
  crest-livestock-YYYYMMDD.dump
```

Also check, via the Supabase dashboard for this specific project (Settings -> Database -> Backups):
whether automatic daily backups and/or PITR are enabled for its plan tier, and the retention window.
This was not checked this session (no access) and must not be assumed either way.

## Auth Hardening

**Login throttling: implemented and verified.** Migration 012 adds a global, append-only
`login_attempts` log (no RLS, matching `users` -- no tenant data, only the trusted server queries
it). `authenticate()` in `src/server/auth.ts` now refuses to even run a password comparison once an
email has 10+ failed attempts in the last 15 minutes -- a real database-backed lockout, not a
disabled UI button, per the mission's explicit instruction. Verified:
- `tests/auth-database.test.ts` -- 10 failed attempts lock out the 11th, even with the *correct*
  password; a different, unrelated email is never affected by another email's lockout. Passes
  locally (PGlite) and against real hosted Supabase staging.
- One hosted run of this exact test failed once under full-suite concurrent load against the
  Supabase pooler (timing/connection contention, not a logic bug -- confirmed by re-running the test
  in isolation, which passed, and then re-running the entire hosted suite twice more, both fully
  green). Documented rather than hidden: if this flakes again under CI's own concurrency, consider
  serializing this specific test or widening the lockout window rather than assuming it is broken.

**Password reset / invites: not attempted this session**, unchanged from
`docs/AUTHORIZATION_MODEL.md`'s existing "intentionally not built yet" list. No email provider is
configured; building token domain/backend boundaries without a delivery mechanism was judged lower
value than the storage/spatial/sensor work this session's mission explicitly prioritized first.

## Observability

**Not attempted this session.** No structured logging, request/correlation ID, or `/api/health`
changes were made. Flagged as open, same as the prior session.

## Security Findings

Focused adversarial pass, not exhaustive:
- **Storage:** cross-tenant, forged-path, and MIME/size checks are unchanged and still hold (see
  `tests/captures.test.ts`, all passing); newly verified signed-URL expiry and cross-pen/cross-tenant
  reference-photo rejection (see Sensor Photo Association above). Still unverified: anything that
  requires a real bucket (see Supabase Storage above).
- **Spatial:** unchanged from the prior session -- cross-tenant geometry access, forged
  geometry/degenerate polygons, and oversized geometry are all still rejected (existing Zod +
  trigger + PostGIS `ST_IsValid` checks); not re-tested this session since no spatial-entry code
  changed.
- **Sensor-photo relation (new this session):** cross-pen capture reference rejected (composite FK +
  service-level check); cross-tenant capture reference rejected (same mechanism); a placement with a
  deleted/nonexistent capture id is rejected by the FK at insert time (captures are append-only/never
  deleted in normal operation, so this is a defense-in-depth check, not a live scenario). All four
  covered by the new `tests/expansion-database.test.ts` test.
- **Auth:** login throttling closes the "no rate limiting" gap `docs/AUTHORIZATION_MODEL.md` flagged.
  Timing-safe comparison for unknown emails is preserved (the lockout check happens before the
  comparison, but always for a normalized email regardless of whether it exists, so it does not add a
  new existence oracle).

## Migrations

Before: 10 (`001_foundation.sql` .. `010_postgis_spatial_foundation.sql`).
After: 12 -- `011_sensor_placement_reference_photo.sql` and `012_login_throttling.sql` added.
001-010 untouched. Both new migrations applied and verified against the real hosted Supabase staging
project (confirmed via direct schema queries, not assumed from `db:migrate`'s own success message).

## Tests

Before (per the prior handoff): 128 passed / 0 failed hosted, 126 passed / 5 skipped local.
After: **133 passed / 0 failed** hosted (Supabase staging, `TEST_DATABASE_URL` +
`RUNTIME_DATABASE_URL`, ~648s), confirmed twice (one earlier single-test flake, isolated and
resolved, see Auth Hardening above) -- **128 passed / 5 skipped** local (PGlite). +5 net new tests:
sensor-placement reference-photo test (6 assertions covering same-pen, no-photo, cross-pen,
cross-tenant), login-throttling test, plus the migration-count assertion updated (10 -> 12).

## Browser Journeys

Before: 10 Playwright journeys, all passing (prior session's baseline, re-confirmed at the start of
this session). After: **11 journeys, all passing** locally against PGlite + the new local fake
storage server. New: `tests/e2e/spatial.spec.ts` -- manager uploads a pen reference photo, measures
the pen layout, registers a sensor, places it with the reference photo attached, creates a
sensor-check task assigned to an invited field worker; the worker signs in, opens the task, follows
"Open sensor location", sees the same reference-photo link, records an observation, and completes the
task. Runs at 375px. This is the mission's requested "manager/worker -> pen -> upload -> sensor ->
task -> worker locates and completes" journey, run against the real code paths (real upload action,
real `SupabaseCaptureStorage` HTTP calls against the fake server, real placement/task/observation
services) -- not faked.

Also fixed, not introduced: `tests/e2e/auth.spec.ts`'s `getByRole('heading', {name:'Pen'})` locator
was ambiguous once the pen capture gallery's always-rendered "Pen photographs" `<h2>` existed (this
predates this session but was apparently never re-verified end-to-end after that heading was added) --
added `exact: true`, matching the existing convention used everywhere else in that same test file.

## Known Issues

- The hosted `npm test` run took ~648s (10-11 minutes) -- unchanged network-latency characteristic of
  the Supabase pooler, not a regression.
- One hosted test run showed a single transient failure under full-suite concurrent load (see Auth
  Hardening); resolved on re-run, documented rather than hidden.
- `next start` (used by the e2e webServer) serves the last production build, not live source --
  anyone iterating on page components locally must re-run `npm run build` before `npm run test:e2e`
  picks up the change, exactly as this session rediscovered mid-debugging. Not a new issue, but worth
  calling out since it cost real debugging time this session.

## Unverified Areas

- `SupabaseCaptureStorage` against a **real** Supabase Storage bucket (still no credentials/MCP
  reach; verified only against a local fake server this session -- see Supabase Storage above).
- Mobile camera-capture UX on a real device (still no device available; `capture="environment"` +
  file-picker fallback verified structurally and at 375px viewport only).
- Sensor telemetry at scale (thousands-tens of thousands of readings) -- Phase 6, not attempted.
- PostGIS GiST index selection at meaningful row counts -- Phase 7, not re-attempted.
- Backup/restore/PITR for the staging project -- documented, not rehearsed (no `pg_dump` binary, no
  dashboard access this session).
- CI actually running -- still no remote.
- Password reset / invite-flow email delivery.
- Observability/structured logging.
- Broader adversarial security pass requiring a real storage bucket (revoked-user storage access,
  unsigned/public object access, a genuinely forged path against Supabase's real API).

## Production Blockers

1. No git remote -- CI has still never executed a single run, on any commit, ever. **Needs a GitHub
   repository URL from the user; see Git above.**
2. Pen capture storage has no real provider credentials -- the upload UI exists, is now proven
   end-to-end against a faithful fake, but will throw a clear `StorageConfigError` in production
   until `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/`PEN_CAPTURE_BUCKET` are provisioned against a
   real private bucket. **Needs the user to grant this session's Supabase MCP connection access to
   project `upllftxmmlrojewlptkv`, or supply the three credentials directly.**
3. No backup/restore rehearsal has ever been performed against the staging project, which now holds
   real accumulated schema history and (disposable, clearly-tagged) test data.
4. Password reset / invite-flow email delivery remains unbuilt.
5. No observability/structured logging beyond the existing health check.

## Exact Next Task

The moment either (a) `upllftxmmlrojewlptkv` becomes reachable via Supabase MCP, or (b)
`SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/`PEN_CAPTURE_BUCKET` are supplied directly: create the
private bucket per the Bucket Configuration steps above, set the three environment variables, and
run the real round-trip + adversarial list from the original mission (upload -> object exists ->
metadata exists -> authorized view URL works -> image retrievable -> cross-tenant denial -> invalid
MIME -> oversized file -> forged pen ID -> cross-tenant pen -> duplicate request ID -> duplicate with
different content -> revoked user -> viewer upload attempt -> field-worker upload -> signed URL
expiry) against the **real** bucket, not the fake server this session used. Second priority: get a
GitHub repository URL from the user so CI can run for the first time ever.

## Important Files

- `src/server/geography.ts` -- spatial repository (unchanged this session; now has a real UI
  consumer).
- `src/app/farms/[id]/map/page.tsx` -- farm map, now PostGIS-backed.
- `db/migrations/011_sensor_placement_reference_photo.sql`,
  `db/migrations/012_login_throttling.sql` -- new migrations.
- `src/server/sensors.ts`, `src/domain/sensors.ts` -- placement schema/service, reference-photo
  linkage.
- `src/app/environment/[id]/page.tsx`, `src/app/pens/[id]/location/page.tsx`,
  `src/app/pens/[id]/location/pen-viewer.tsx` -- sensor detail and pen location UI.
- `src/server/auth.ts`, `db/migrations/012_login_throttling.sql` -- login throttling.
- `scripts/fake-storage-server.ts`, `scripts/e2e-server.ts` -- local fake Supabase Storage for e2e.
- `tests/e2e/spatial.spec.ts` -- the new end-to-end journey.
- `docs/PEN_CAPTURE_STORAGE.md` -- storage design (unchanged; bucket creation steps repeated above
  for convenience).
