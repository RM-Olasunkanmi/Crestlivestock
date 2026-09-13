# CrestLivestock Current State

Last verified: 2026-08-27
Task: CL-ROF-001
Evidence rule: repository behavior overrides historical documentation.

## Product Form

- FACT: CrestLivestock is an advanced interactive design prototype, not a production application.
- FACT: The implementation is `Spatial livestock intelligence platform-handoff/spatial-livestock-intelligence-platform/project/CrestLivestock.dc.html`, executed by the generated `support.js` runtime.
- FACT: The workspace was not a Git repository when verification began.
- FACT: No package manifest, build pipeline, CI, deployment configuration, application test suite, or reproducible application command exists.
- FACT: The separate AI Product Studio directory is an unconfigured template, not current CrestLivestock memory.
- UNKNOWN: The GPT-5.6 Sol takeover audit named in the founder brief is not present as a separate workspace artifact. Its recommendation is treated as a claim to validate, not repository evidence.

## Working Prototype Capabilities

- FACT: The prototype generates one synthetic farm, five houses, twelve zones, seventy-two pens, twelve sensors, and simulated staff.
- FACT: Interactive screens exist for Overview, schematic Farm Map, Environment, Pen Intelligence, Tasks, and Economics.
- FACT: In one browser session a manager-like user can log population events, replace the latest physical count, create and assign tasks, record field observations, complete tasks, run production cycles, and record costs and revenue.
- FACT: Tasks retain a plain-language Farm / House / Zone / Pen breadcrumb and observations link to tasks.
- FACT: Sensor freshness and environmental status are represented separately in parts of the interface.
- FACT: Synthetic data is generally labelled as demo or simulated.

## Data And Persistence

- FACT: All data is browser component memory. Reload regenerates demo data and loses all changes.
- FACT: There is no backend, API, database, migration, object storage, local durable store, or service worker.
- FACT: Population ledger events append in memory, but physical counts do not preserve history. A new count overwrites `lastAccountedCount` and `lastAccountedAt`.
- FACT: Expected population is derived from opening population and events, but cached `expectedPop`, `observedPop`, and `variance` values can diverge from the ledger.
- FACT: Production cycles and economics exist only in memory. Closing a cycle can snapshot a stale latest count without requiring or identifying fresh evidence.
- FACT: Environmental history is simulated arrays, not timestamped observation records with actor, source, unit, and quality provenance.
- FACT: Decisions are live derivations. Tasks store a partial origin snapshot but not an immutable decision record with exact evidence references and rule version.

## Identity, Authorization, And Tenancy

- FACT: There is no login, authentication, session, authorization, organization, membership, or role enforcement.
- FACT: The displayed manager identity and staff roster are synthetic.
- FACT: The active model has one singleton farm, not a farms collection.
- FACT: Some reads filter by `farmId`, but the main task list and staff selectors do not consistently do so.
- FACT: No client-side filter is a security boundary. Farm A / Farm B isolation does not exist.

## Spatial Truth

- FACT: Farm, house, zone, and pen shapes are schematic SVG rectangles generated from hardcoded layout values.
- FACT: Pen dimensions and sensor coordinates are synthetic. Existing latitude/longitude values must not be migrated as real coordinates.
- FACT: No GeoJSON import, CRS, geometry provenance, geometry version, topology validation, basemap, or spatial query exists.
- FACT: The displayed pen `Centroid` is derived from the rectangle origin rather than its centroid, even within the schematic model.
- FACT: Hierarchy IDs are a useful prototype concept, but they are not authoritative asset identities and are not safely scoped for multiple farms.
- RECOMMENDATION: Keep PostGIS deferred until authoritative geometry or real spatial queries exist. A pilot can use validated, versioned GeoJSON stored in PostgreSQL JSONB if only import, display, and containment validation are required.

## Simulation Integrity

- FACT: Reset regenerates spatial, population, and sensor data while retaining tasks, observations, cycles, and economic records.
- FACT: Stable regenerated IDs hide dangling references but do not preserve the evidence those records originally referenced.
- FACT: Demo and real-farm data are not separate modes because no real-farm mode exists.

## Mobile And Offline

- FACT: There is no worker login or worker-only assigned-task journey.
- FACT: Task descriptions persist in state but are omitted from task cards, so workers cannot see captured instructions in the existing workflow.
- FACT: There are no phone breakpoints; fixed sidebar, panels, and multi-column grids make the field workflow unsuitable for common phone widths.
- FACT: `syncStatus: local-only` is metadata only. There is no cache, queue, retry, idempotency, reconnect handling, or visible pending-sync behavior.

## Security And Deployment

- FACT: No secrets were found because no backend integration exists.
- FACT: The generated runtime executes component code through `new Function`, supports external script loading, and uses wildcard cross-window messaging without an origin check.
- FACT: Runtime React dependencies are fetched from a CDN. The runtime source project and license record are absent.
- FACT: There is no production deployment, environment configuration, monitoring, backup, rollback, or security header configuration.
- RECOMMENDATION: Do not promote the generated design runtime into the operational application. Preserve it as reference and build a conventional tested application.

## Tests

- FACT: No application automated tests exist.
- FACT: The studio validation script tests only template completeness.
- FACT: Independent Stage 1 smoke tracing confirmed prototype logic for simulation, tasks, observations, cycles, and economics, but did not establish browser, mobile, accessibility, persistence, or security readiness.

## Blocking Gaps For A Real Farm Pilot

1. Persistent backend and migrations.
2. Authentication, role authorization, organization membership, and farm access enforcement.
3. Append-only physical counts and reconstructable population history bounded by production cycle.
4. Persistent tasks, instructions, observations, economics, cycles, manual environmental records, and immutable decision snapshots.
5. Explicit REAL and DEMO data modes with referentially safe reset.
6. Authoritative GeoJSON onboarding with CRS, provenance, version, and validation.
7. Phone-first worker flow and minimal offline queue with idempotent writes.
8. Automated database, RLS, domain, geometry, mobile, offline, migration, and reload-persistence tests.
9. Reproducible build and deployment foundation.

## Domain Questions Requiring Human Validation

- Whether Farm / House / Zone / Pen and the current poultry terms match the first pilot's actual operations.
- Approved population event vocabulary and whether cycle placement is an event, a cycle opening snapshot, or both.
- Maximum acceptable age of a physical count at production-cycle close.
- Meaning and validation of cost and revenue categories and cycle allocation.
- Environmental units, quality statuses, and any operational thresholds. No veterinary or scientific thresholds are approved.

## Current Team Decision Status

- RECOMMENDATION: The Real Operations Foundation Pilot remains the correct next milestone, with one refinement: treat it as a new conventional application foundation that preserves validated workflows and visual language, not as incremental productionization of the generated runtime.
- STATUS: Awaiting Stage 2 specialist review and synthesis gate before implementation.
