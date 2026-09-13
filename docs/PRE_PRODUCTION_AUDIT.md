# Crest Livestock Pre-Production Audit

Date: 2026-09-13
Scope: Entire extracted `Crest-Livestock-main` repository
Audit rule: Executable repository behavior overrides documentation, comments, and historical summaries.

## Executive Verdict

Crest Livestock is a substantial interactive product prototype, not an application that can accept real farm data. Its strongest assets are a coherent visual language, an explicit Farm / House / Zone / Pen operating model, and several connected manager workflows. Its implementation consists of one generated 2,701-line HTML component running through a generated 1,911-line browser design runtime. There is no conventional source application, backend, database, authentication, authorization, durable storage, API, test suite, build, CI/CD, deployment configuration, or operational environment.

The prototype is useful as a workflow and design reference. It must not be incrementally promoted into production. The correct next milestone is a conventional, typed, tested application foundation that ports only validated workflows.

## Audit Method

The audit included:

- Inventory of all 83 extracted files and comparison with the supplied ZIP archive.
- Direct review of the root documents, product documents, generated HTML, generated runtime, and AI Product Studio template.
- Repository-wide searches for manifests, lockfiles, databases, migrations, APIs, environment files, tests, CI, deployment, persistence, network integrations, and incomplete/mock indicators.
- JavaScript syntax compilation of the 121,262-character prototype logic block with Node.js 24.21.0.
- Execution of the only supplied validator, `ai-product-studio-template/scripts/validate-studio.ps1`.
- A temporary Playwright/Chrome smoke test against the generated HTML at desktop and 375px mobile widths. No product files were changed by the browser test.

No Git verification was possible. This extraction has no `.git` directory and the `git` executable is not installed in the environment.

## Repository Composition

| Area | Files | Actual role |
| --- | ---: | --- |
| Root | 2 | README and minimal `.gitignore` |
| `docs/` before this audit | 5 | Product intent, proposed direction, and prior current-state notes |
| Generated handoff | 4 | Nested README, preview image, historical journal, prototype HTML/runtime |
| AI Product Studio template | 72 | Generic unconfigured process template, not Crest Livestock application code |

The product implementation is:

- `Spatial livestock intelligence platform-handoff/spatial-livestock-intelligence-platform/project/CrestLivestock.dc.html`
- `Spatial livestock intelligence platform-handoff/spatial-livestock-intelligence-platform/project/support.js`

The handoff archive and extracted directory contain the same listed files. The generic studio template is 72 of 83 original extracted files and materially obscures the small product surface.

## What Has Been Built

### Product model

The prototype deterministically generates:

- One synthetic farm, `FARM-001`, named Farm Alpha.
- Five houses.
- Twelve zones.
- Six pens per zone, 72 pens total.
- One sensor per zone, 12 sensors total.
- Four simulated staff members.
- Synthetic population opening values, mortality events, physical counts, environmental readings, activity readings, sensor histories, dimensions, and coordinates.

Evidence: `CrestLivestock.dc.html:1001-1007`, `1049-1150`, `1215-1250`.

### Implemented screens

Six screens render and navigate in a browser:

1. Overview
2. Farm Map
3. Environment
4. Tasks
5. Economics
6. Pen Intelligence, internally named `cage`

Evidence: `CrestLivestock.dc.html:75-742`, `2000-2027`, `2631-2695`.

The sidebar also displays disabled placeholders for Livestock, Activity, Production, Alerts, Reports, and Settings. These are not implemented modules (`CrestLivestock.dc.html:2000-2011`).

### Implemented in-session workflows

- Toggle light/dark theme.
- Navigate the farm hierarchy and schematic map.
- Inspect zone, pen, sensor, environment, activity, and generated trend views.
- Run nine simulation choices that mutate generated state.
- Append population addition/removal events.
- Replace a pen's latest physical count.
- Create, assign, advance, cancel, and complete tasks.
- Attach field observations to tasks.
- Start and close production cycles.
- Record cost and revenue entries.
- Calculate totals, category summaries, population-days, cost ratios, cycle comparisons, population reconciliation, and recurring task counts.

Evidence: `CrestLivestock.dc.html:1153-1212`, `1391-1628`, `2030-2627`.

## What Is Actually Functional

The following behavior was verified in Chrome, not merely inferred:

- The prototype boots from the extracted HTML with no initial page exception.
- Overview, Farm Map, Environment, Tasks, Economics, and Pen Intelligence navigation paths render.
- An offline-sensor simulation mutates the selected zone and permits creation of a data-issue task.
- The created task appears in the Tasks screen during that browser session.
- Reload reconstructs the generated baseline and removes the created task.
- The desktop shell renders at 1440 by 900.
- The only supplied validator passes 72 template files and 26 role prompts.

The validator does not test Crest Livestock. It validates only the generic AI Product Studio template.

## Mocked, Static, Hardcoded, Or Disconnected

| Capability or presentation | Actual state |
| --- | --- |
| Farm, hierarchy, staff, sensors, population, readings, trends, dimensions, coordinates | Deterministic generated demo data |
| Spatial map | Schematic SVG rectangles, not surveyed geometry or a GIS map |
| Latitude/longitude | Fabricated from SVG pixel positions (`CrestLivestock.dc.html:1129-1135`, `2235-2236`) |
| Environmental history | Arrays of values without per-reading timestamps, source, unit, or quality provenance |
| Alerts | In-memory simulation outputs with no acknowledge/resolve lifecycle |
| Identity | Static manager presentation and hardcoded staff; no login or session |
| `syncStatus: local-only` | Metadata only; no local database, queue, retry, sync, or conflict engine |
| Search | Visible but has no binding, handler, or results (`CrestLivestock.dc.html:68`) |
| Farm selector | Visible dropdown affordance but no action (`CrestLivestock.dc.html:42-45`) |
| Monitoring status | Always displays `MONITORING ACTIVE` (`CrestLivestock.dc.html:70`) |
| Simulation speed | 1x/5x/10x changes state but does not affect execution (`CrestLivestock.dc.html:1225`, `1629-1630`, `2315-2320`) |
| Gradual simulation | Immediate assignments, not timed changes |
| Accounting integration | None; all economic entries are manual in-memory demo entries |
| Sensor integration | None; no physical device, ingestion API, or event stream |
| Disabled sidebar areas | Placeholders, not partial pages |

## Broken And Misleading Behavior

### P0: blocks use with real data

1. **All operational data is lost on reload.** Tasks, observations, counts, cycles, costs, and revenue are component memory (`CrestLivestock.dc.html:1215-1250`). Browser execution directly reproduced task loss on reload.
2. **There is no identity or security boundary.** Anyone opening the page has every manager action. No organization, membership, role, authorization, tenant isolation, backend validation, or audit identity exists.
3. **There is no authoritative spatial truth.** Shapes and coordinates are synthetic. No GeoJSON import, CRS, source provenance, topology validation, geometry versioning, or spatial query exists.
4. **The runtime is not a production security foundation.** It evaluates component and imported code with `new Function` (`support.js:842-850`, `1194-1223`), exposes code/template mutation APIs on `window` (`support.js:1871-1901`), and accepts cross-window messages without origin/source validation (`support.js:1384-1419`).
5. **No reproducible product lifecycle exists.** There is no product manifest, lockfile, build, lint, typecheck, test command, CI, deployment, monitoring, backup, rollback, or runbook.

### P1: corrupts or contradicts operational evidence

1. **Sensor failures can be reported as nominal.** Overview visibility is based on flagged pens rather than zone/sensor failures (`CrestLivestock.dc.html:2035`, `2672`). A browser test reproduced an offline sensor while both `All zones nominal. No attention items.` and `MONITORING ACTIVE` remained visible.
2. **Population has two competing sources of truth.** The multi-signal scenario changes cached `observedPop` but not `population.lastAccountedCount` (`CrestLivestock.dc.html:1201-1208`). Overview, ledger, cycle close, and performance then use conflicting values (`2032`, `2140`, `1549`, `1758-1783`).
3. **Physical counts overwrite evidence.** Recording a count replaces two scalar fields rather than appending a count observation (`CrestLivestock.dc.html:1413-1419`). Historical reconstruction is impossible.
4. **Simulation reset invalidates retained records.** Reset regenerates population histories and readings while retaining tasks, observations, cycles, costs, and revenue (`CrestLivestock.dc.html:1307-1309`). Reused stable IDs conceal the changed evidence.
5. **Economic scope can be false.** A house, zone, or pen scope can be saved without selecting the required entity (`CrestLivestock.dc.html:1568-1595`).
6. **Economic cycle links can conflict with scope.** Changing house or zone does not clear `econCycleId`, and submission does not verify ownership or hierarchy consistency (`CrestLivestock.dc.html:1561-1564`, `1583-1595`).
7. **Population-days ignores its cycle opening snapshot.** `openingPopulationAtStart` is captured but the calculation starts from original placement and ledger events (`CrestLivestock.dc.html:1520-1542`). A divergent physical count therefore does not establish the cycle denominator.
8. **Cycle close can mislabel stale evidence.** It copies the latest physical count regardless of count age and presents it as closing population (`CrestLivestock.dc.html:1545-1550`, `2510-2518`).
9. **Population events permit impossible values.** Removal may exceed available population. Zero/negative expected values then feed unguarded percentage calculations (`CrestLivestock.dc.html:1038-1047`, `1264-1275`, `1402-1411`, `1735-1738`).
10. **Environment decisions mix unrelated domains.** Population variance is labeled `kind:'environment'`, then appears in environment/sensor rollups (`CrestLivestock.dc.html:1263-1269`, `1281-1290`, `2580-2599`).
11. **Direct Pen Intelligence initialization is invalid.** `initialScreen` permits `cage`, but no initial pen is selected and the template dereferences `selectedCage` (`CrestLivestock.dc.html:584-740`, `959`, `1218-1220`).

### P2: fragile workflows and quality defects

1. Task status can become `ASSIGNED` with no assignee, and completed/cancelled assignments remain editable (`CrestLivestock.dc.html:409-413`, `1478-1488`).
2. Cancelling a task while its completion editor is open can leave completion state able to overwrite it as completed (`CrestLivestock.dc.html:428-449`, `1490-1511`).
3. A filtered-empty task list says no tasks exist rather than no tasks match (`CrestLivestock.dc.html:382-384`, `2398-2402`).
4. Task descriptions are captured but omitted from task cards (`CrestLivestock.dc.html:846-850`, `1465`, `2402-2443`).
5. Numeric parsing accepts prefixes such as `12abc`; invalid submissions fail silently (`CrestLivestock.dc.html:1402-1419`, `1568-1582`).
6. IDs use `Date.now()`, creating collision and distributed/offline identity risk (`CrestLivestock.dc.html:1462`, `1538`, `1584`, `1615`).
7. Scenario reset does not consistently restore population or trend history (`CrestLivestock.dc.html:1155-1160`).
8. Alerts never resolve, can duplicate, and always display `Just now` (`CrestLivestock.dc.html:1293-1305`, `2151-2155`).
9. Missing sensor freshness falls through to `LIVE` (`CrestLivestock.dc.html:1708-1724`, `2263-2267`).
10. Empty or one-value trend arrays produce invalid SVG points (`CrestLivestock.dc.html:1788-1795`).
11. The runtime silently makes a second request for the current document (`support.js:158-164`). Under `file://`, browser smoke testing recorded `net::ERR_FAILED`; initial render survives because the failure is swallowed.

## Mobile And Accessibility Baseline

The current interface is desktop-only in practical terms.

- At a verified 375px viewport, the sidebar remained 232px wide, leaving 143px for the main application column.
- The shell hides overflow and uses fixed multi-column layouts (`CrestLivestock.dc.html:1804-1805`, `1843-1847`, `1873-1882`, `1918`, `1936`, `1953`).
- No product media queries exist.
- Panels are not semantic dialogs and do not trap/restore focus or support Escape (`CrestLivestock.dc.html:746-955`).
- Most fields lack programmatically associated labels and are not inside forms.
- Clickable alert rows are mouse-only (`CrestLivestock.dc.html:118-126`).
- The document has no language or title (`CrestLivestock.dc.html:1-7`).
- Charts lack accessible summaries, active navigation lacks `aria-current`, dynamic outcomes are not announced, and important map status is color-dependent.
- Search explicitly removes focus outline without replacement (`CrestLivestock.dc.html:1833`).
- Small low-contrast metadata and controls create likely WCAG failures, especially white text on the dark-theme cyan accent.

There is no automated or durable manual accessibility evidence.

## Runtime, Dependencies, And Supply Chain

- `support.js` says it is generated from `dc-runtime/src/*.ts` and rebuilt with Bun (`support.js:1`). Neither source, Bun configuration, nor a package manifest is present.
- React 18.3.1 and ReactDOM 18.3.1 are fetched from unpkg at runtime (`support.js:1143-1146`, `1823-1847`). Babel 7.29.0 is a latent external dependency for JSX imports.
- React/Babel URLs are pinned with SRI, but generic external imports are fetched and executed without an integrity allowlist.
- Google Fonts is another startup network dependency (`CrestLivestock.dc.html:11-12`).
- If CDN loading fails, raw content is hidden and no user-facing recovery screen exists (`support.js:1906-1910`).
- `new Function` requires CSP `unsafe-eval`; dynamic and inline styles also conflict with a strict production CSP.
- There is no license, notice, third-party attribution inventory, dependency scanning, or runtime source provenance record.

## Documentation Reliability

The root `README.md` and `docs/CURRENT_STATE.md` are broadly correct about production maturity. They are not a complete account of the prototype's later workflows and defects.

`project/CRESTLIVESTOCK.md` is a chronological 1,868-line development journal, not reliable current-state documentation. Earlier sections say tasks, cycles, and economics are not built while later sections and code show they are. Other material contradictions include:

- Claims of real dimensions despite generated values.
- Claims that physical counts are immutable despite scalar overwrite.
- Claims of structural multi-farm readiness despite a singleton `data.farm`, hardcoded farm staff, and unscoped task/staff reads.
- Claims of timestamped environmental history despite plain value arrays.
- Repeated `verified`, `live-tested`, and `frozen` statements without scripts, fixtures, reports, or captured evidence.

The generic `ai-product-studio-template/.ai-team` files are explicitly unconfigured (`UNSET`, `UNKNOWN`, no active task). They must not be interpreted as Crest Livestock memory.

## Missing Before A Serious Product

### Product and domain

- Named first pilot customer and one full-cycle acceptance definition.
- Human validation of hierarchy, livestock vocabulary, count/event policy, cycle boundaries, count freshness, economics categories/allocation, and any operational thresholds.
- Explicit REAL and DEMO data modes.
- Manager and worker responsibilities, including a phone-first assigned-task journey.
- Honest system boundaries for manual records, external field data, and future sensors.

### Application and data

- Conventional typed frontend and backend projects with pinned dependencies.
- Durable PostgreSQL schema and versioned migrations.
- Append-only population events and physical count observations.
- Immutable evidence/decision snapshots with actor, source, timestamp, rule version, and exact references.
- Transactional tasks, observations, cycles, costs, revenues, and environmental observations.
- Referential constraints and domain invariants, including one open cycle per pen.
- Authoritative farm spatial import contract with source CRS, provenance, stable external IDs, validation, and versioning.
- Collision-resistant IDs and idempotency keys.
- Explicit API/service contracts and structured error handling.
- Offline local store and queue only if the pilot genuinely requires disconnected field work.

### Security and operations

- Authentication, organizations, memberships, roles, and server-enforced farm access.
- Fail-closed Row Level Security or equivalent policy enforcement with adversarial tests.
- Secrets/environment model and separate local/staging/production environments.
- Strict CSP-compatible production build, security headers, dependency/license management, and threat model.
- CI gates for format, lint, types, unit, integration, policy, migration, UI, mobile, and accessibility tests.
- Deployment, health checks, observability, alerting, backup/restore testing, rollback, incident response, and audit-log retention.

## Recommended Work Order

### 1. Establish source control and decision ownership

- Initialize Git and make an archival baseline commit containing this audit and the untouched handoff.
- Move or clearly segregate the generic AI Product Studio template.
- Name an accountable product owner and domain approver.
- Convert unresolved architecture choices into dated ADRs.

Exit gate: repository history and document precedence are unambiguous.

### 2. Approve the pilot contract

- Define one organization, one farm, manager and worker journeys, one complete production cycle, and explicit exclusions.
- Resolve population/count/cycle/economics terminology and invariants with an actual operator.
- Define six to ten executable acceptance journeys, including reload, cross-user, cross-farm denial, stale evidence, and phone/offline cases.

Exit gate: engineers can distinguish required pilot behavior from prototype decoration.

### 3. Build the conventional foundation

- Select and record the stack. Supabase/PostgreSQL/Auth/RLS is reasonable but not approved by this repository.
- Create the typed app, lockfile, local setup, migrations, seed strategy, and test harness.
- Establish organization, membership, farm, hierarchy, identity, and audit metadata first.
- Add CI immediately around deterministic local commands.

Exit gate: a clean machine can build and test the same artifact, and Farm A cannot access Farm B.

### 4. Deliver the first persistent vertical slice

Implement farm hierarchy plus append-only population events and physical count observations. Prove persistence across reload/user sessions and historical reconstruction within a cycle. Do not port dashboards first.

Exit gate: expected population and every physical observation can be reconstructed with who/where/when/source.

### 5. Deliver the worker task loop

Port decision-to-task creation, assigned-task viewing, visible instructions, observation capture, completion evidence, and immutable snapshots. Make this phone-first. Add the minimum offline queue only after confirming the pilot connectivity requirement.

Exit gate: a worker can complete the end-to-end journey on a common phone and a manager can audit it after reload.

### 6. Add cycles and economics only after evidence semantics are approved

Implement cycle constraints, fresh close-count policy, validated scope/cycle allocation, decimal money handling, and independently tested denominators. Preserve `INSUFFICIENT DATA` behavior.

Exit gate: calculations reconcile against fixtures and cannot silently use stale or mismatched evidence.

### 7. Add real spatial onboarding and manual environmental records

Import one authoritative pilot farm with provenance and versioning. Store timestamped environmental observations with units, source, and quality. Defer PostGIS and IoT infrastructure until actual query/device requirements justify them.

Exit gate: no generated coordinate can be mistaken for authoritative farm geometry.

### 8. Production hardening and pilot release

Complete mobile/accessibility testing, threat modeling, monitoring, backups/restores, rollback, support runbooks, privacy/retention decisions, and a staging rehearsal using non-production data.

Exit gate: release, recovery, access isolation, and core user journeys have independent evidence.

## Explicit Non-Priorities

Do not prioritize ML, veterinary diagnosis, predictive alerts, cross-farm benchmarking, accounting automation, advanced GIS, hardware control, drones, satellite data, generalized multi-species ontology, or additional dashboard modules. None addresses the current absence of durable, secure, trustworthy operational evidence.

## Baseline Conclusion

The project has validated enough interaction concepts to justify continued development, but it has not yet built a production software foundation. Preserve the prototype as reference, port the smallest operator-approved workflows into a conventional system, and treat persistence, historical truth, authorization, mobile field usability, and reproducible delivery as the next product features.
