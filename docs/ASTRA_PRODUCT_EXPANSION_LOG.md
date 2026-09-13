# Astra product expansion log

## Start — 2026-09-13
- Read all nine required documents, migration history and executable service/action boundaries.
- Code precedence: operational routes require authentication; preserve this over older DEMO-fallback prose.
- Git unavailable. PostgreSQL credentials/server verification remains outstanding.
- Sequence: form reliability → cycles → economics → sensors/local pen workflow → integration → final gates.

## A — Form reliability
- Older hierarchy/evidence/reconciliation and membership inputs retain failed submissions. Named validation errors; pending buttons; transient success notice; corrected manual source label.
- React select reset required a per-attempt form remount, proven by regression at 375px.
- Typecheck, build, 86 baseline tests and targeted mobile browser journey passed.
- Next: production cycles with database-generated snapshots.

## B — Production cycles
- Farm/zone/pen cycles, non-species-specific production types, legal transitions, overlap rejection, actor attribution and immutable definition/evidence.
- Database captures activation pen set and per-pen ledger versions. Explicitly approved closing ledger snapshot; never uses stale physical counts.
- Completed metrics are version-bounded. Four new database tests passed; typecheck passed.
- Decision: current ledger closure only; physical-count closure is deferred. Start becomes actual activation time.
- Next: auditable economics.

## C — Economics
- Exact PostgreSQL decimal ledger, positive expense/revenue entries, immutable full reversals, same-tenant/hierarchy/cycle allocation and fixed organization currency.
- Owner/manager-only financial access. Real summaries and category totals; no invented animal denominator.
- Six expansion database tests and typecheck passed.
- Next: sensors and pen field workflow.

## D/E — Sensors and local pen location
- Device registry, extensible configured channels, bounded atomic transport-independent ingestion, immutable readings and retry conflict checks.
- Six explicit health states, inclusive warning/critical thresholds, quality handling and freshness precedence. Visible pages refresh health every 30 seconds.
- Measured immutable pen layout, append-only relocation history, bounds checks, 2D keyboard/touch viewer, linked sensor-check tasks and existing observation/completion loop.
- Capture metadata table added; no reconstruction or file-hosting claims.
- 16 expansion domain/database tests, typecheck and lint passed. Browser integration follows.
- PostgreSQL/PostGIS unavailable: local driver is PGlite, no test URL, psql or Docker.
- Next: dashboard and GIS foundations; optional renderer evaluation.

## F/G/H — Dashboard, GIS, hardening
- Operations summary on home route: expected livestock, 30-day mortality, active/closing-soon cycles, unresolved count variances, finance totals (owner/manager only), sensor exceptions with pen-location links; field_worker sees scoped assigned-tasks view.
- GIS foundation: farm_geo_features with Point/LineString/single-ring Polygon, WGS84 range checks, vertex/shape guards, provenance metadata, immutability, RLS; operational farm map with numbered evidence list and pen-location links. No PostGIS/MapLibre/Turf/Terra Draw/deck.gl installed; geometry stays portable for a future PostGIS adapter.
- PlayCanvas: investigated via release/license check only; no dependency installed, no PoC built — 2D SVG viewer remains the field path. Boundary documented in handoff.
- Security: hierarchy service now re-verifies active membership + exact role per transaction (revoked/role-changed callers denied); membership manage methods re-derive acting role from server session. Health endpoint returns ok/unavailable only. Production PGlite refused without explicit local-test flag; example-session-secret refused in production.
- Final gates: typecheck pass, lint pass, 114 unit/integration pass (10 files), 9 migrations applied/checksummed, build pass, 10/10 browser journeys pass, npm audit 0 vulnerabilities. Clean npm ci not run (Windows EPERM history); node_modules reused.
