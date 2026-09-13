# Crest Livestock Astra Product Expansion Handoff

## Starting State

Continuation from `docs/ASTRA_TASKS_HANDOFF.md`. Verified foundation preserved: Next.js 16 / React 19 / strict TypeScript / Zod / PGlite-local + PostgreSQL-compatible migrations / RLS tenant isolation / auth with five roles / farm→zone→pen hierarchy / append-only population ledger + physical counts + reconciliation / task lifecycle with per-row access / 84 unit-integration tests + 8 browser journeys per brief baseline (working tree measured 86 unit-integration at session start; see Tests Added for reconciliation of the count).

No applied migration (001–004) was modified. Git remains unavailable in this environment. No hosted PostgreSQL/Supabase credentials, no psql/Docker, no PostGIS were available; all verification is PGlite-local plus code-level PostgreSQL compatibility.

## Form Reliability

- `src/app/actions.ts` (`SaveState`) now returns `{ error, values, attempt }`; `src/app/record-form.tsx` remounts per attempt (`key={state.attempt}`) and renders all inputs from submitted values. Covers farm/zone/pen/event/count plus reconciliation reason. Success path unchanged (redirect + transient notice); `src/app/save-notice.tsx` clears `?saved=1` from the URL and hides the banner on next input/submit.
- Membership `invite-form` / `membership-row` preserve failed input the same way and gained accessible labels for role/status selects.
- Regression proof: `tests/forms-actions.test.ts` (5 kinds × retained fields + reconciliation note + attempt counter) and `tests/e2e/population.spec.ts` extension asserting failed quantity/type values persist and no success banner appears.
- Duplicate submissions discouraged via existing request-UUID retry keys plus pending (disabled) submit buttons.

## Production Cycles

- Non-species-specific cycles: `production_cycles` (migration 005) with farm (required), zone/pen (optional, pen requires zone), name/code/species/production_type, `planned|active|completed|cancelled`, start/planned-end/actual-end, opening/closing JSONB evidence, closure note, creator/closer attribution, notes.
- Lifecycle `planned→active|cancelled`, `active→completed|cancelled`, enforced in Zod/service (`cycleTransitions`) AND the `validate_cycle_change` trigger. Terminal states immutable; definition columns immutable after insert; evidence columns writable only by the trigger.
- Opening evidence: database-generated `cycle_population_snapshot` freezes the activation pen set (species-matched, case-insensitive, migration 009) plus per-pen `{ penId, population, version }` (version as text for bigint precision). Start becomes actual activation time. Later pens/events cannot rewrite it.
- Closing evidence: explicit confirmation note required; completion AND active-cancellation both freeze a fresh snapshot over the opening pen set (`zz_cycle_cancellation`, migration 009). Stale physical counts are never used.
- Metrics (`CycleService.detail`): duration, opening/closing populations, additions (birth/acquisition/opening), mortality, removals (sale/slaughter), signed corrections, survival `(opening+additions−mortality)/(opening+additions)` only for completed cycles with positive basis and zero correction events. Overlapping active scopes rejected via farm-level advisory lock + scope-overlap check.
- UI: `/cycles`, `/cycles/[id]` with scope selects, transition forms, snapshot references (`<details>` with exact JSON), pen/farm evidence links. Formulas documented inline.

## Economics

- One auditable ledger: `economic_records` (migration 006), NUMERIC(18,2) amounts as strings end-to-end (no float money), positive-only, expense/revenue kinds, extensible snake_case categories, 9-currency whitelist, optional quantity+unit pair, description, occurred_at, cycle allocation, reverses_id, actor attribution.
- Rules: cross-tenant cycle rejected; cycle must belong to the same farm and contain the entry location (service + trigger); pen requires zone; negative/exponent/zero/3-decimal amounts rejected; first entry fixes the org ledger currency (no silent conversion); future dates rejected; corrections are full immutable reversals (reversal-of-reversal rejected; reversal must exactly match original scope/kind/category/amount/currency/quantity/unit and be at/after the original); UPDATE/DELETE rejected.
- Summaries: expenses, revenue, gross margin, per-category net totals, feed-cost share; cost-per-animal shown as `Insufficient data` (no approved denominator invented). UI `/economics` with cycle filter, latest-50 list, per-record reversal form.

## Sensors

- Registry: `sensor_devices` with farm/zone/pen scope, external device id (unique per org), type/manufacturer/model, lifecycle (`installed|maintenance|retired`), installed/last-seen timestamps, configurable stale/offline windows (offline > stale enforced).
- Channels: `sensor_channels` per (sensor, metric) with unit pinned per channel, inclusive warning/critical bands with containment validation (critical encloses warning), 32-channel-per-device cap (migration 009). Metric keys extensible; no poultry-only assumptions.
- Readings: `sensor_readings` append-only, id retry keys with conflict rejection, unit must match channel, finite values, no future observed_at, quality (`valid|suspect|invalid`), source reference, actor attribution. Ingestion (`SensorService.ingest`) is transport-independent, bounded (1–200), deterministic order, atomic; only `installed` devices accept readings; `last_seen_at` is monotonic max(observed_at) so delayed imports never move freshness forward. Trigger + service double-enforced.

## Environment

- Real-data only: `/environment`, `/environment/[id]` show latest reading per channel (observed DESC, received DESC), 100-row received history, empty states, no simulated telemetry anywhere.
- Manual/import reading entry requires channel + matching unit + source label ("not automatic live telemetry"). Device sensor-check task creation from the device page.

## Alert Logic

- Six states: `healthy|warning|critical|stale|offline|unknown` (`src/domain/sensors.ts`). Freshness (observed age vs stale/offline windows) takes precedence over thresholds; suspect/invalid quality → `unknown`; unconfigured thresholds → `unknown`, never healthy; inclusive threshold edges warn/critical; device rolls up worst of channels with critical > offline > stale > warning > unknown > healthy; non-installed lifecycle → `offline`.
- UI never shows healthy/live when data is missing or old; `/environment` shows problem counts; visible pages re-evaluate every 30s + on visibility change (`freshness-refresh.tsx`). Domain tests lock edges (stale at exactly stale window, offline at exactly offline window).

## Pen Spatial Location

- `pen_layouts`: measured length/width (+optional height), grid interval (≤100 lines/axis), origin landmark, orientation 0–359°, reference label; first layout immutable (revision tooling deferred).
- `sensor_placements`: local_x/y (+optional z), location label, landmark description; device must belong to the pen AND a layout must exist; coordinates bounded by layout (z bounded by height when set); relocations append new rows, latest wins, history retained.
- 2D SVG viewer (`pen-viewer.tsx`): outline, grid, origin/axis labels, selectable sensor markers with status colors, tap/click + keyboard (Enter/Space, focus ring, aria-pressed/labels), device list as non-map alternative, latest readings per channel, `X/Y/Z` + landmark detail, mobile-safe at 375px. Global farm GPS explicitly separated from local pen metres in copy.

## Phone Capture Architecture

- `pen_captures` table only (migration 007 + capture validator 009): capture_id, pen, type (`photo|panorama|guided_sequence|reconstructed_model`), file reference (string, no storage backend claimed), captured_at (no future), capturer, viewpoint, notes. RLS + immutability triggers. No upload endpoint, no reconstruction service, no fake photogrammetry. Ready for a future storage adapter.

## GIS

- `farm_geo_features` (migration 008): farm/zone/pen scope, 8 feature types, GeoJSON Point/LineString/single-ring Polygon (≤500 vertices, ≤100KB), SRID locked to 4326, source/acquired/capture-method/optional accuracy, creator, immutability, RLS. Validation in Zod (range, ring closure, nonzero area, segment-intersection, antimeridian guard) AND trigger (shape presence, WGS84 ranges, ring closure, vertex cap).
- `/farms/[id]/map`: fitted SVG overview (NOT a distance/area or navigation tool — labeled as such), numbered features, evidence list with provenance + accuracy (`Unknown` when unset), links to pen field locations / zones. Latest 100 per farm.
- PostGIS NOT available or tested; no MapLibre/Turf/Terra Draw/deck.gl/PMTiles installed. Geometry JSON stays directly portable to a future PostGIS `geometry(Geometry,4326)` column + GiST index; antimeridian case explicitly deferred to that projection adapter.

## PlayCanvas

- Status: NOT BUILT, no dependency installed. Investigation limited to release/license verification (PlayCanvas engine v2.22.2 MIT; MapLibre v6.9.0 BSD-3-Clause checked for the GIS decision and also not installed).
- Prescribed boundary for any future PoC: optional client-only viewer reading pen geometry + placements + health via existing services; owns no business data, coordinates, tasks, or field flow; orbit/zoom + markers only, no animal models. The working 2D SVG viewer is the supported field path; do not gate operations on a 3D experiment.

## Dashboard

- `DashboardService.summary` + `OperationsSummary` on the home route: expected population (all ledger), 30-day mortality, active cycles + closing-soon (7d incl. overdue), unresolved latest-count variances (historical exceptions, explicit fresh-evidence guidance), finance totals for `economics.read` roles only, sensor exceptions (up to 200 devices, top 5 linked to pen locations), recent task summary retained.
- Field workers see only their assigned-tasks slice; finance hidden without `economics.read`. All numbers from live queries; no fabricated scores.

## Role-specific UX

- Owner/manager: full operations + finance + production + team + alerts.
- Supervisor: create/assign/update/perform/override tasks, cycles, sensors, spatial; no finance.
- Field_worker: scoped "My tasks" dashboard, perform/observe own tasks, evidence writes, sensor-linked location workflow; no hierarchy/cycle/finance/spatial writes, no org-wide aggregates.
- Viewer: read-only (`task.read_all` + hierarchy/evidence reads where granted by existing routes); no writes.
- One app, capability-gated sections — not four apps.

## UI/UX

- Reuses existing design tokens/panels/cards/metrics; new pages (`/cycles`, `/economics`, `/environment`, pen location, farm map) follow established patterns. Forms share `ProductForm` (locations cascade, values retained, pending states, inline errors). Tables/cards keep overflow-wrap for long values. No gradients/glass/marketing copy/fake live badges; loading = pending buttons, errors = inline alerts, empty states everywhere.

## Accessibility

- Practical pass: semantic headings/labels, aria-pressed/labels on viewer controls, focus-visible rings, keyboard-operable markers + device-list alternative, `aria-live` selection detail, `aria-busy` on product forms, touch-sized controls, 375px verified. No formal WCAG certification claimed. Known gap: farm-map SVG is `role=img` with numbered list fallback (acceptable) rather than per-feature keyboard nodes — future work.

## Security Review

- Re-verified per-request: all new services extend `OperationScope.scoped`, which re-checks active membership + capability fresh from DB inside the RLS transaction. LivestockService hardened this session to also re-verify `actorUserId` still active AND role unchanged (kills stale-constructed services after revoke/demotion); invite/updateMembership re-derive acting role/user from the server session instead of trusting caller args.
- Covered by tests: cross-tenant cycle/economics/sensor/geo reads+writes denied; forged zone/pen/cycle/sensor/task ids rejected at service + trigger; revoked/suspended denied; viewer/field_worker finance denied; field_worker sensor-ingest denied; role-escalation (field_worker→owner invite) denied; hidden-field tampering (economics scope, observation scope, task-sensor scope) rejected server-side; ingestion auth (`sensor.ingest`) enforced; direct-SQL evidence UPDATE/DELETE rejected by triggers; XSS via JSX escaping only (no dangerouslySetInnerHTML); SQL via parameterized queries; secrets via env-only + production example-secret refusal.
- Accepted residual (pre-existing pattern, unchanged): same-org `DomainError "not found"` vs `AuthorizationError` wording can confirm existence of a same-org row id to an already-authenticated member. Noted, not silently fixed.
- No dedicated external pentest; review is code + adversarial-test based.

## Performance

- Indexes: cycles_operations, economics_summary/cycle, telemetry_latest/history, devices_location, placement_latest, geography_farm. Limits: cycles 100, economics 50, devices 200, device history 100, geo 100/map, ingestion ≤200/batch, channels ≤32/device, geo ≤500 vertices/100KB.
- Risks watched: sensor-history growth (latest-per-channel via LATERAL; overview capped), dashboard aggregates (count-filtered, single-transaction), N+1 avoided via bulk fetches + in-memory joins, map rerenders (static SVG, no library). No Kafka/queues/workers introduced.

## Database Migrations

- 005_production_cycles: cycles table, snapshot function, lifecycle trigger, overlap guard, RLS + grants.
- 006_economics: decimal ledger, reversal model, currency/scope/chronology trigger, immutability, RLS + grants.
- 007_sensors_and_pen_locations: layouts, devices, channels, readings (+reading trigger), placements (+bounds trigger), task_sensor_links (+exact-scope trigger), pen_captures, RLS/grants/immutability loop.
- 008_farm_geography: geo features + validation/immutability triggers, RLS + grants.
- 009_expansion_integrity_hardening: species-matched snapshots + bigint-safe versions, cancellation snapshots, geography shape guard, 32-channel cap, capture validator.
- 001–004 untouched. `npm run db:migrate` → applied + checksums verified (9 migrations).

## Authorization Changes

- New capabilities in `src/domain/auth.ts`: `cycle.manage` (owner/manager/supervisor), `economics.read` + `economics.write` (owner/manager), `sensor.manage` + `sensor.ingest` (owner/manager/supervisor), `spatial.manage` (owner/manager/supervisor). Enforced in service layer (`OperationScope` + `LivestockService`) and UI gating; RLS tenant policies on all 12 new tables.

## Dependencies Added

None. No new runtime or dev dependencies.

- Evaluated but REJECTED for this session (no install): MapLibre (BSD-3-Clause, REFERENCE ONLY — future map renderer), Turf (MIT, REFERENCE ONLY — future spatial calcs), Terra Draw (MIT, REFERENCE ONLY — future editing), PlayCanvas engine (MIT, EXPERIMENTAL ONLY — optional future viewer), PostGIS (GPLv2 with open-source exception, ADOPT-BEHIND-ADAPTER when a real PostgreSQL/PostGIS instance exists), deck.gl/PMTiles/shadcn/Radix/TanStack Table/React Hook Form (REJECT — unneeded).
- Replacement strategy: all spatial/rendering stays behind service+GeoJSON boundaries, so any future adoption is adapter-only with zero schema rewrites.

## Tests Added

- `tests/expansion-database.test.ts` (14 tests): cycle snapshot immutability, lifecycle/overlap/confirmation enforcement, cross-tenant + revoked denial, activation pen-set freeze, decimal economics + reversals + currency lock, foreign-cycle/farm/role denial, ingestion idempotency/conflicts/immutability, out-of-order freshness, sensor auth, placement bounds + relocation history, linked task scope + worker observation flow, GIS provenance/immutability/isolation, species exclusion + cancellation freeze, stale-service revocation + forged-role denial.
- `tests/expansion-domain.test.ts` (6 tests): freshness precedence edges, inclusive thresholds/quality/device rollup, unknown-config safety, money validation, terminal-state + grid bounds, GIS geometry validation.
- `tests/forms-actions.test.ts` (6 tests): failed-submission retention across all 5 legacy kinds + reconciliation note.
- `tests/deployment.test.ts` (2 tests): production PGlite refusal, migration-credential separation.
- `tests/database.test.ts`: migration-count assertion updated 4→9 (stale assertion only).
- `tests/e2e/population.spec.ts`: failed-input retention assertions.

## Browser Journeys

- Before: 8 journeys (population ×4 viewports, restart, auth ×3, tasks ×1 — per brief counting).
- After: 10 passing, incl. new `tests/e2e/expansion.spec.ts` (375px): signup → farm/zone/pen → opening event → plan/activate/close cycle with explicit confirmation → economic entry → pen layout → sensor register/channel/critical reading → device placement → pen viewer → linked sensor task → assign/start/observe/complete with reload persistence + viewport-fit check.
- Full `npm run test:e2e`: 10/10 green (~1.7 min).

## Final Verification

- `npm run typecheck`: pass.
- `npm run lint`: pass, zero warnings.
- `npm test`: 114 passed, 0 failed (10 files).
- `npm run db:migrate`: 9 migrations applied, checksums verified.
- `npm run build`: pass (all 17 routes incl. `/api/health`).
- `npm run test:e2e`: 10/10 pass.
- `npm audit`: 0 vulnerabilities.
- Clean `npm ci`: NOT run (Windows EPERM file-lock history with `@next/swc` binaries; reused working `node_modules`). No lockfile changes made.

## Known Bugs

- Farm-map SVG uses independent axis fitting: relative positions are indicative, not survey rendering. Labeled in UI; acceptable for evidence linking, not for measurement.
- Same-org existence-oracle wording (see Security Review) — accepted, pre-existing pattern.
- Pen layout immutability means a mis-measured layout has no correction UI yet (new placement rows work around device positions, not geometry itself).
- Economics currency is org-fixed by first entry; a mistaken first currency has no UI correction path (requires DBA decision, not silent edit).

## Unverified Areas

- Real PostgreSQL/Supabase (incl. RLS under connection pooling, `crest_app` provisioning, backup/restore): never exercised — no credentials/server available.
- PostGIS behavior, TLS cookie behavior behind proxies, multi-instance PGlite contention (PGlite remains single-process local-only by design), Safari/Firefox/assistive-tech testing, email delivery / password reset / rate limiting (all pre-existing gaps, unchanged).

## Production Blockers

1. No source control: Git still not installed; no commits/remote/CI execution. Commit this tree first where Git exists.
2. No hosted PostgreSQL/Supabase staging with least-privilege runtime role verification.
3. No email delivery (invitee must pre-register), no password reset, no login throttling.
4. No backup/restore rehearsal, observability, or deployment pipeline beyond the existing GitHub workflow file.

## Deferred Work

PlayCanvas PoC, PostGIS migration, MapLibre/Terra Draw adoption, photo/file uploads for captures, observation supersession links, pagination beyond current LIMITs, recurring tasks/checklists, cost-per-animal denominator, layout revision UI, currency correction workflow.

## Important Files

- `db/migrations/005_production_cycles.sql` through `009_expansion_integrity_hardening.sql`
- `src/domain/cycles.ts`, `economics.ts`, `sensors.ts`, `geography.ts`
- `src/server/cycles.ts`, `economics.ts`, `sensors.ts`, `geography.ts`, `dashboard.ts`, `operation-scope.ts`
- `src/server/livestock.ts` (membership re-verification hardening)
- `src/app/cycles/`, `economics/`, `environment/`, `pens/[id]/location/`, `farms/[id]/map/`, `operations-summary.tsx`, `product-form.tsx`, `product-actions.ts`, `save-notice.tsx`, `freshness-refresh.tsx`, `api/health/route.ts`
- `tests/expansion-database.test.ts`, `expansion-domain.test.ts`, `forms-actions.test.ts`, `deployment.test.ts`, `e2e/expansion.spec.ts`
- `docs/ASTRA_PRODUCT_EXPANSION_LOG.md` (this session's checkpoint log)

## Best Next Engineering Task

Provision a real PostgreSQL (then PostGIS) staging instance, run all 9 migrations + full suite (`TEST_DATABASE_URL`) against it, verify `crest_app` least-privilege behavior there, and only then build the PostGIS adapter + upload backend for `pen_captures`. Do not start with rendering polish.

## Decisions Future Engineers Must Preserve

- Code over docs when they conflict; authenticated routes stay authenticated — never restore a DEMO fallback.
- Never modify applied migrations; snapshots, ledger, readings, geo, placements stay append-only/immutable with explicit corrections.
- Opening/closing cycle evidence is database-generated ledger-snapshot JSON with species-matched pen sets and bigint-safe versions; never substitute stale counts.
- Money stays NUMERIC-as-string; org currency fixed by first entry; reversals only, never edits.
- Freshness beats thresholds; unknown beats healthy; no simulated telemetry ever presented as live.
- Local pen metres and global WGS84 never mix; never invent precision.
- Capability + per-transaction membership re-verification + RLS stay layered; never cache roles in cookies or trust caller-supplied acting roles.
- New libraries stay behind adapters (REFERENCE/EXPERIMENTAL ONLY until a staging DB justifies them).

Path: `docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md`
