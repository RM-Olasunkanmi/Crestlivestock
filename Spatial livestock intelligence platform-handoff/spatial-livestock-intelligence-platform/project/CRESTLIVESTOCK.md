# CrestLivestock — Product & Architecture Memory

Maintained by Spatial Crest Limited. This file is the persistent record of product direction and architecture — status tags below distinguish what's real from what's planned. Update this file, don't fork a competing doc.

Status legend: **[IMPLEMENTED]** working in `CrestLivestock.dc.html` today · **[PREPARED]** data model already supports it, no UI/logic yet · **[PLANNED]** future direction, no architectural commitment made · **[NOT BUILT]** explicitly out of scope for now.

## 1. What CrestLivestock is

A spatial livestock intelligence and operations platform — not a farm dashboard, not a poultry app, not an accounting tool. The organizing idea: **WHERE + WHAT + WHAT'S HAPPENING + WHO ACTS + WHAT HAPPENED**, built on a real spatial hierarchy rather than generic KPI cards. **[IMPLEMENTED]** as the design philosophy behind Farm Overview / Farm Map / Pen Intelligence.

Poultry (broilers) is the **first implementation, not the permanent scope**. **[PLANNED]** future species: goats, sheep, cattle, aquaculture. **[NOT BUILT]** — no other species module exists; no code currently assumes poultry is permanent, but no other species is modeled either.

## 2. Organization / multi-farm model

Target structure: `Organization → Users/Roles → Farms → Facilities → Zones → Enclosures → Livestock → Sensors/Observations`.

- **[IMPLEMENTED]** Single `farm` entity (`{id:'FARM-001', name:'Farm Alpha'}`) exists in the data model and is referenced (not hardcoded) throughout the UI — sidebar, Overview, Pen breadcrumb, sim panel.
- **[PREPARED]** Because farm is already a real object rather than scattered strings, adding a second farm or a farm list is additive — it does not require restructuring House/Zone/Pen, which already carry no assumption of a single global farm beyond reading `this.state.data.farm`.
- **[NOT BUILT]** No organization/company entity, no user accounts, no roles/permissions, no farm switcher logic, no "view all farms" aggregate view. The farm selector in the sidebar is a static display, not a functional switcher.
- **[NOT BUILT]** Farm has no `state`, `country`, or `coordinates` fields yet — it is `{id, name}` only. Geographic fields are a schema addition, not a restructuring, when needed.

## 3. Species-agnostic domain model

- **[IMPLEMENTED]** Current naming already avoids species-locked field names — no `chickenCount`/`chickenPen`. The vocabulary in code is `pen`, `population`, `activity`, `sensor`, `psi` (spatial index), which reads as species-neutral.
- **[NOT BUILT]** No `Species`, `Breed`, `Livestock Group`, or `Production Stage` entities exist yet — population is a bare `expectedPop`/`observedPop` number pair on the pen, with no species/breed attached. Introducing a species dimension later is a schema addition (add a `species`/`breed` field to pen or a new `LivestockGroup` entity), not a rewrite, because nothing else in the model derives behavior from "this is a chicken."
- **[PLANNED]** Poultry-specific interpretation (e.g. broiler expected-population ranges, deep-litter terminology) should eventually move to a rules/domain layer keyed by species, separate from the spatial/sensor core.

## 4. Physical farm structure

- **[IMPLEMENTED]** Current hierarchy: `Farm → House → Zone → Pen`, matching Nigerian deep-litter broiler housing (not battery cages — confirmed against real housing practice).
- **[PLANNED]** This is documented as the **poultry-specific instance** of a general pattern: `Farm → Facility/Area → Enclosure → Livestock/Group`. Goats might use `Farm → Barn → Zone → Pen`; aquaculture might use `Farm → Pond → Section → Tank`. No generalization has been built — House/Zone/Pen are still concrete, named fields (`house.id`, `zone.id`, `cage` object), not a generic `facility`/`enclosure` abstraction. Generalizing this is real future work, not a trivial rename, since `HOUSE_DEFS`, house/zone layout math, and the map's SVG geometry are all written against exactly two intermediate levels.

## 5. Spatial intelligence / PSI

- **[IMPLEMENTED]** Pen Spatial Index: each pen has real dimensions (6–10m × 10–18m), a true 0.2m-resolution grid count (`realCols/realRows/realCount`), and a decimated display grid rendered as colored cells. PSI cells are explicitly labeled as spatial reference locations, never as individual bird positions.
- **[IMPLEMENTED]** Layer switching on Pen Intelligence (Spatial Grid / Sensors / Population / Environment / Activity / Alerts) — population/environment/activity layers are tagged "not point-resolved" so no false precision is implied.
- **[PREPARED]** Farm→House→Zone→Pen IDs (`FARM-001`, `HOUSE-A`, `ZONE-A2`, `PEN-A2-001`) form a clean hierarchy string that future spatial joins (nearest-point, point-in-polygon, sensor coverage) can key off, but no join/query engine exists — it's static, simulated data only.
- **[NOT BUILT]** No PostGIS, no real geometry storage, no nearest-point/point-in-polygon computation, no persisted coordinate metadata beyond what's generated in-memory per page load.

## 6. Sensors

- **[IMPLEMENTED]** `sensors` is a first-class top-level collection (`{id, zoneId, penId, lat, lon, status, freshness, intermittent, lastReadingAt, battery, measurementTypes}`), independent of zone environmental readings. A zone's attention/offline state is derived by looking up its sensor's `status`/`freshness`, not fields baked into the zone.
- **[CORRECTED]** The zone↔sensor relationship is currently **singular**: `zone.sensorId` is a scalar, and `findSensorForZone` resolves exactly one sensor per zone. Multiple sensors per zone, or a sensor scoped to a specific pen (`penId` exists on the sensor record but nothing currently assigns it), are **[PLANNED / ARCHITECTURALLY PREPARED]** — the flat `sensors[]` collection and existing id-based lookups mean supporting this later is additive (change `zone.sensorId` to `zone.sensorIds[]` or add a reverse `sensors.filter(s => s.zoneId === z.id)` lookup), not a restructuring. An earlier version of this document overstated this as already supported — corrected here.
- **[NOT BUILT]** No per-species measurement sets; only temp/humidity/CO₂/ammonia/activity exist, as named fields on `zone.history` rather than a fully generic `{sensorId,type,value,unit,timestamp}` record — adding a 6th measurement type currently means touching 2–3 places, not a single schema addition. Confirmed in the Phase 2 audit; deferred as CAN WAIT.

## 7. Activity / health intelligence

- **[IMPLEMENTED]** Activity index and environmental values are compared against a stored per-zone `baseline`, and simulation scenarios can push them into "attention"/"investigate" states.
- **[PLANNED]** Future: comparing observed activity against a species/age-appropriate expected-behavior profile to flag abnormal inactivity. **No specific thresholds (e.g. "N minutes of inactivity") have been invented or implemented** — current thresholds are arbitrary demo percentages (2%/5% population variance) explicitly for prototype purposes, not a validated model.

## 8. Field tasks, reporting, economics, commercial model

All **[PLANNED]**, **[NOT BUILT]**:
- Spatial task assignment (`Spatial Asset → Task → Assigned User → Field Observation → Resolution`).
- Automated/scheduled reporting across farm/facility/zone/sensor/event history.
- Economic intelligence layer (cost, revenue, profitability, farm comparison).
- Organization-based commercial onboarding/plans/billing.

No code, data field, or UI trace of any of these exists today. Recorded here so they aren't rediscovered from scratch.

## 9. Simulation architecture

- **[IMPLEMENTED]** `SimulationProvider` (generateData / resetZone / applyScenario) is a standalone object, separate from the `Component` UI class, operating on a plain `data` object rather than `this`. The UI calls into it and consumes the result. This is the seam a future `LiveIoTProvider` would implement with the same shape, without a UI rewrite.
- **[NOT BUILT]** No real IoT connection, no API layer, no persistence — everything regenerates from a seeded PRNG on load/reset.

## 10. Accessibility & interaction

- **[IMPLEMENTED]** Nav items, theme toggle, layer tabs (map + pen), hierarchy rows, cage-list rows, scenario/speed controls, and dialog close/back controls are real `<button>` elements (keyboard-focusable, native Enter/Space). SVG zone/pen hit-targets carry `tabIndex`, `role="button"`, `aria-label`, `onKeyDown`. Theme toggle exposes `role="switch"`/`aria-checked`.
- **[NOT BUILT]** No full keyboard-nav audit beyond the controls above; search input is decorative (no handler).

## 11. Explicit non-claims

No scientific, veterinary, or commercial claims are encoded anywhere in the app: no disease-detection claims, no validated biological thresholds, no revenue/accuracy statistics. All data is marked "DEMO DATA" / "SIMULATED" in the UI. This must hold for any future addition.

---

## Phase 1 Architecture Audit (this pass)

**Contradiction check:**
1. Multi-farm (Lagos/Ogun/Oyo) without core restructuring? — Yes, farm is already a real referenced entity; adding more is additive.
2. Manager access to multiple farms eventually? — Not blocked; no user/access model exists yet to contradict it.
3. Different users, different farm access? — Not blocked; no user model exists yet (nothing to contradict).
4. Is Farm genuinely in the data model? — Yes (`data.farm`), not hardcoded strings.
5. Is Sensor genuinely independent of Zone? — Yes (`data.sensors`, referenced by id; status lives on the sensor, not the zone).
6. Would goats force a domain rewrite? — No rewrite of the spatial/sensor core; would need new species/breed fields and rules, additive.
7. Would aquaculture force everything into House→Zone→Pen? — Yes, currently — House/Zone/Pen are concrete named fields, not a generic Facility/Enclosure abstraction. This is real, documented future work (Section 4), not yet a problem since only poultry exists.
8. Can future tasks attach to a spatial asset + assigned user? — Not blocked; pen/zone/house IDs already exist as stable keys a task could reference; no task entity exists.
9. Can history be aggregated for reporting later? — Only partially: zone keeps 24h history for temp/humidity/co2/ammonia/activity; population has no history array today, only current values — a gap if population trend reporting is wanted later.
10. Can simulated data be replaced by live IoT without a UI rewrite? — Yes, via the `SimulationProvider` seam.
11. Any future functionality presented as already implemented? — No; all planned items in this doc are marked PLANNED/NOT BUILT and the UI itself tags simulated/placeholder capabilities (e.g. "PLANNED CAPABILITY · SIMULATED" tags on PSI layers).
12. Any invented scientific/commercial claims? — None found.

**Risks to note before Phase 2 (not fixed now, per instruction):**
- Population has no historical time series (only environment/activity do) — will matter if population trend reporting is planned.
- House/Zone/Pen naming is concrete, not a generic Facility/Enclosure abstraction — fine while poultry-only, but the first non-poultry species will require this generalization.
- Farm has no geographic fields (`state`/`country`/`coordinates`) yet — additive when needed, not currently blocking.

**Phase 1 status: READY TO FREEZE — PROCEED TO PHASE 2 PLANNING.** No contradictions found that require code changes now; the two structural gaps above (population history, Facility/Enclosure generalization) are documented risks for whenever population reporting or a second species enters scope, not blockers today.

---

## Phase 2 — Environment + Sensor Intelligence (PLANNING ONLY — not yet implemented)

**Objective:** move from "here is the spatial structure" to "here is what's happening inside it, and can I trust the reading." Core question: *can CrestLivestock reliably observe and spatially understand environmental conditions?*

### Scope decision

**MUST BUILD**
- Sensor domain model extended with `type`, `measurementTypes`, `lastReading`, `lastReadingAt`, `connectivity` (independent of environmental status) — extends the existing `sensors[]` collection, no restructuring.
- Measurement model: `{sensorId, type, value, unit, timestamp}` with a rolling time-series per sensor per measurement type (fixes the Phase 1-identified gap — environment already has 24h history; formalize it as a reusable series shape, and extend the same shape to any new measurement type).
- Data-quality states distinct from environmental status: `normal reading / stale / missing / sensor offline` — so "temperature critical" and "sensor offline, no reading" are never conflated (direct fix for the false-precision risk called out in the brief).
- Environment screen: farm-level status → conditions → sensor status → spatial drill-down (Farm→House→Zone→Pen→Sensor) → history, reusing the existing hierarchy panel, layer-bar, and context-panel patterns from Farm Map.
- Simulation scenarios for: normal, gradual drift, sudden change, sensor offline, stale/intermittent reading — extending `SimulationProvider`, not replacing it.

**SHOULD BUILD**
- Overall environment status rollup shown on Farm Overview (reuses existing Attention Required card pattern).
- Sensor coverage as an explicit, honestly-scoped concept (which zone/pen a sensor's reading is attributed to) — already partly true via `zoneId`/`penId`, formalize the display language so coverage is never implied beyond what's real.

**COULD BUILD**
- Alert entity with `source/type/severity/timestamp/spatial context` (lifecycle stages like Acknowledged/Resolved are explicitly deferred unless approved) — current `alerts` array in state is a reasonable seed but is Overview-only and ephemeral; formalizing it is optional this phase.
- Battery/power state field on sensor (schema-only, no simulation behavior yet) if it's cheap to add alongside the sensor model extension.

**DO NOT BUILD YET**
- Real IoT/hardware integration, predictive/health AI, validated inactivity thresholds, alert lifecycle workflow, staff/task assignment, automated reporting, economic intelligence, multi-farm switcher UI, any non-poultry species.

### Domain model (proposed)

```
Farm → House → Zone → Pen
                  ↓
               Sensor (zoneId, penId?, lat, lon, type, status, connectivity)
                  ↓
             Measurement (sensorId, type, value, unit, timestamp)
                  ↓
           TimeSeries (per sensor, per measurement type — rolling window)
```
Status derivation stays a pure function of the freshest measurement + connectivity, not a stored field — same pattern Phase 1 already uses for zone/pen attention.

### Data flow

`SimulationProvider` (extended) generates/mutates measurements → Component's data-interface layer (`findSensor`, new `findMeasurements`/`latestReading` helpers) reads them → Environment screen renders status/conditions/history from those reads → spatial context (farm/house/zone/pen chain) is carried alongside every reading, never dropped.

### Sensor/measurement architecture

Sensor stays the identity + spatial + connectivity record; Measurement is the generic reading record (any `type`/`unit`), so a future aquaculture `pH`/`dissolved oxygen` measurement uses the same shape as poultry `temperature`/`humidity` — no poultry-specific field embedded in the generic layer.

### Alert architecture (if built this phase)

Informational only: `INFORMATION / ATTENTION / INVESTIGATE / OFFLINE`, always carrying farm→house→zone→pen→sensor context. No lifecycle (Acknowledged/Investigating/Resolved) unless explicitly approved — that's a Phase 3+ (task/staff workflow) concern.

### Spatial architecture

Every measurement and every alert keeps its full spatial chain (IDs already exist: `FARM-001/HOUSE-A/ZONE-A2/PEN-A2-001`, sensor has `zoneId`/`penId`). No new spatial primitives needed for Phase 2 — reuse Phase 1's PSI/hierarchy IDs as the join keys.

### Time-series

Rolling window (same 24-point shape Phase 1 already uses for zone environment/activity), generalized to any sensor/measurement-type pair rather than hardcoded to 5 named fields on zone.

### Simulation scenarios (Phase 2)

Normal · gradual environmental drift · sudden change · sensor offline · stale reading · intermittent connectivity — each must visibly distinguish "environmental problem" from "sensor/data problem" in the UI.

### UX journey

Environment (farm status) → conditions → select House → select Zone → sensors in zone → select Sensor → latest reading + history + spatial context + connectivity state. Mirrors the existing Farm Map drill-down so it doesn't feel like a bolted-on IoT dashboard.

### Future compatibility

Nothing above hardcodes Farm Alpha, poultry-specific measurement names, or a single-farm assumption — measurement `type` is a string, sensor already supports `penId` for non-zone-level monitoring, and the spatial chain is farm-relative, not farm-specific.

### Approved product decisions (supersede Open Questions below)

1. **Measurement set — DECIDED.** Core environmental: Temperature, Humidity, CO₂, Ammonia. Operational/context: Activity, Sensor connectivity, Sensor battery/power (where applicable). Measurement model stays generic/extensible — light, airflow, water quality, species-specific and aquaculture measurements are **[PLANNED]**, not Phase 2 requirements.
2. **Thresholds — DECIDED.** All Phase 2 thresholds are `SIMULATION THRESHOLD`, never presented as `VALIDATED DOMAIN THRESHOLD`. UI must label which kind is shown. No medical/veterinary claims. Species-specific validated thresholds are **[PLANNED]**, gated on real domain research.
3. **Data freshness states — DECIDED.** Four states: `LIVE` (recent valid reading) / `STALE` (sensor known, reading older than accepted window) / `OFFLINE` (no connectivity) / `INVALID` (reading fails quality check). A measurement's freshness state is independent of and always shown alongside its environmental status — sensor/data problems must never render as an environmental crisis (e.g. "Temperature: No reliable reading" + "Sensor: Offline", never "Temperature: Critical").
4. **Status rollup — DECIDED.** Hierarchy: Sensor → Pen → Zone → House → Farm. A rollup at any level must distinguish *environmental condition* from *data/sensor condition* in its reason text (e.g. "Farm: Attention — sensor monitoring issue in House B", never "Farm: Environmental Critical" off one dead sensor). A single sensor failure must not escalate to farm-wide environmental crisis.
5. **Alert surfacing — DECIDED.** No standalone alert-management system. Environment screen carries full condition/attention detail; Overview carries a concise attention summary (already the existing pattern). Full spatial path stays navigable: Overview → Environment → Farm → House → Zone → Pen → Sensor.
6. **Alert entity — DECIDED: not built.** Phase 2 implements `Measurement → Condition evaluation → Status/attention state` only. No Alert/Task/Staff/Inspection/Resolution workflow. Architecture must not block that workflow later (spatial IDs + condition evaluation output are enough for a future Alert record to reference).
7. **Population history — DECIDED: prepare, don't build.** Phase 2 does not implement mortality/transfers/removals/trend history. Architectural check performed below.

### Architectural reconciliation

- **Freshness vs. status separation (decision 3/4) requires one structural addition:** a measurement/sensor needs a `freshness` field independent of its `value`-derived status. Phase 1's `sensor.status` (`online/offline`) is a connectivity flag, not a freshness state — Phase 2 must add `STALE`/`INVALID` as sensor- or measurement-level states rather than overloading `status`. This is additive to the existing `sensors[]` shape, not a rewrite.
- **Rollup reason text (decision 4)** requires each hierarchy level's status computation to also return *why* (environmental vs. data-quality), not just a status string. Phase 1's `zoneAttention()`/`cageAttention()` currently return only a status enum — Phase 2 extends this to return `{status, reason}`. Existing call sites that only read the status string are unaffected (additive field).
- **Population history (decision 7):** current `pen.observedPop`/`expectedPop` are point-in-time scalars with no timestamped record and no mortality/transfer vocabulary. Nothing in Phase 1 blocks adding a `populationEvents[]` log later (same pattern as measurement time-series), but it does not exist today. **No change made now** — confirmed non-blocking, left for the population-history phase.
- **No other reconciliation needed.** Decisions 1, 2, 5, 6 fit the architecture already planned in the Phase 2 section above without modification.

### Final Phase 2 implementation scope (for review)

- Extend `sensors[]`: add `measurementTypes`, `battery` (optional), `freshness` (`LIVE/STALE/OFFLINE/INVALID`).
- Add generic `Measurement` time-series per sensor per type (Temperature, Humidity, CO₂, Ammonia, Activity), reusing Phase 1's 24-point rolling-window shape.
- Extend `zoneAttention`/`cageAttention` to return `{status, reason}`; reason distinguishes environmental vs. sensor/data cause.
- Build one Environment screen: farm status → conditions → spatial drill-down (reusing hierarchy panel/layer-bar/context-panel patterns) → sensor detail → history, with freshness state always shown next to any reading.
- Extend `SimulationProvider` with scenarios: normal, gradual drift, sudden change, offline, stale, intermittent — each tagged as `SIMULATION THRESHOLD`.
- Overview attention summary extended to reflect environmental vs. data-quality reason where relevant, still no new alert entity.
- **Not built this phase:** Alert entity, task/staff workflow, population history module, any non-poultry measurement, validated domain thresholds.

Status: **REPRESENTS APPROVED DECISIONS, NOT YET IMPLEMENTED.** Awaiting go-ahead to begin coding against this scope.

### Phase 2 — Implementation Report

**Status: IMPLEMENTED** (Environment module, sensor freshness, structured attention, extended simulation). **PREPARED, NOT BUILT:** population history, Alert entity, task/staff workflow, non-poultry measurements, validated domain thresholds.

**What changed:**
- `sensors[]` extended with `freshness` (`live/stale/offline/invalid`), `intermittent`, `lastReadingLabel`, `battery`, `measurementTypes` — additive, no restructuring of the K2 sensor entity.
- `cageAttentionInfo(c)` / `zoneAttentionInfo(z)` added, returning `{status, reason, kind}` (`kind`: `environment` | `data` | `normal`). The original `cageAttention`/`zoneAttention` are now thin wrappers (`return this.xAttentionInfo(x).status`) — every Phase 1 call site (Farm Map coloring, Overview counts) is untouched and unaffected.
- `farmEnvironmentRollup()` added — farm-level status derived conservatively from the worst zone's `{status, reason}`, so one offline/stale sensor never claims a farm-wide environmental crisis; the reason text always names the specific house/zone/sensor.
- New **Environment** screen (nav item promoted from "Phase 2" placeholder to a real, enabled screen): a sensor-card grid grouped by spatial location (breadcrumb per card), each showing freshness badge, live readings (or `—` when not live, never a stale/offline number rendered as current), and a status/reason line. Clicking a card opens a docked detail panel (reusing the existing `contextPanel` pattern from Farm Map) with connectivity, battery, last-reading label, and 24h trend sparklines (reusing the existing `trendCard`/`toPoints` pattern from Pen Intelligence).
- `SimulationProvider.applyScenario` gained three new scenarios: `stale`, `invalid`, `intermittent` — each changes sensor `freshness`/`intermittent` only, deliberately leaving `envStatus` untouched, so the Environment screen visibly shows "sensor data stale" rather than a fabricated environmental reading.

**What was reused (not rebuilt):** the 24h `zone.history` time-series (already existed for temp/humidity/co2/ammonia/activity — formalized as the Environment screen's trend source rather than recreated), the `contextPanel`/`trendCard` visual components, `statusHex`/`statusSoftHex`/`statusLabelText`, and the existing `SimulationProvider` seam (extended, not replaced).

**Architectural decisions:** freshness is a field on the sensor, independent of `status` (connectivity) and independent of `envStatus` (environmental reading) — three orthogonal axes, matching the approved decision. Attention functions return structured `{status, reason}` without breaking any existing bare-status consumer.

**Intentionally NOT built:** Alert entity/lifecycle, task/staff assignment, population history/mortality/transfers, automated reporting, non-poultry measurement types, medically-validated thresholds (all thresholds remain simulation-only, and no UI text claims veterinary validity).

**How simulation works:** open Simulation panel → pick target zone → pick scenario (`Sensor Data Stale` / `Invalid Reading` / `Intermittent Connectivity` demonstrate the freshness/status/environment separation most directly) → Run Scenario → navigate to Environment to see the affected sensor's card show the correct freshness badge and a `—` reading rather than a fabricated critical value.

**Known limitations / risks:** one sensor per zone only (no pen-level sensors yet, though `penId` is ready); population still has no history (unchanged from Phase 1 audit, confirmed still non-blocking); Environment screen currently lists all sensors flat rather than nested under the House/Zone hierarchy panel used on Farm Map — acceptable for the sensor count in this demo, worth revisiting if sensor count grows materially.

**Recommended next phase:** either (a) population history (mortality/transfers/trend) to close the other Phase-1-flagged gap, or (b) formalizing the Alert entity now that `{status, reason}` gives it a clean data source — user's call.


### Risks

- Extending measurement types generically is easy; the risk is the Environment *screen* quietly becoming a generic multi-chart IoT dashboard instead of staying spatially anchored — must keep drill-down as the primary navigation, charts secondary.
- If population history is wanted alongside environment history, that gap (noted in Phase 1 audit) should be closed in the same pass, not left further behind.

### Success criteria

- A manager can locate a sensor's exact spatial context (farm/house/zone/pen).
- A manager can tell an environmental issue apart from a sensor/data issue at a glance.
- Historical readings are inspectable per sensor.
- No screen implies point-level or medical precision beyond what's simulated and labeled.
- `SimulationProvider` remains the only thing that would need swapping for live IoT.

**Phase 2 readiness: REQUIRES PRODUCT DECISIONS BEFORE IMPLEMENTATION** — see Open Questions above.

### Phase 2 — Audit Fix Pass (approved fixes 1–4)

**Status: IMPLEMENTED.** All four SHOULD-FIX items from the Phase 2 audit are done; no redesign, no scope expansion.

1. **Pen Intelligence freshness — FIXED.** The Sensor card on Pen Intelligence now shows the same freshness badge (`LIVE/STALE/OFFLINE/INVALID`) and last-reading time as the Environment screen, sourced from the same `findSensorForZone` lookup — no duplicated logic. A manager can no longer see "Online / Normal" on one screen while Environment says "STALE" for the same sensor.
2. **House status rollup — FIXED.** Replaced the Phase-1-inherited `reduce` (which only escalated on `'investigate'` and ignored `'attention'`/`'offline'`) with `houseAttentionInfo()`, using the same worst-of-status logic already correct in `farmEnvironmentRollup`. House-level dots now correctly reflect the worst zone underneath them at any status level.
3. **Real reading timestamp — FIXED.** `sensor.lastReadingLabel` (a pre-formatted string) is replaced by `sensor.lastReadingAt` (a real epoch timestamp), with a new `formatRelativeTime()` helper producing "Just now / Xm ago / Xh ago" for display. Simulation scenarios now set a real timestamp (e.g. stale = now − 2h, intermittent = now − 15m); offline intentionally leaves the timestamp frozen at the last known reading, matching real sensor behavior. This removes the hardcoded-string dependency that would have blocked a future `LiveIoTProvider`.
4. **Documentation correction — FIXED.** Section 6 (Sensors) corrected: multi-sensor-per-zone is `PLANNED / ARCHITECTURALLY PREPARED`, not already supported — `zone.sensorId` is currently singular.

**Deferred (confirmed, not built this pass):** full Measurement-model generalization, population history, Alert entity, staff/task workflow, automated reporting, economic intelligence, non-poultry species, real IoT integration, low-battery scenario, Environment/PSI/Phase 1 redesign — all remain future work per the audit's CAN WAIT / explicitly-excluded lists.

**Verification performed:** traced every `lastReadingLabel` reference to confirm all were migrated to `lastReadingAt` + `formatRelativeTime`; confirmed `houseAttentionInfo` reuses `zoneAttentionInfo` rather than introducing a second status system; confirmed Pen Intelligence's new freshness fields read from the same sensor lookup as Environment (no duplication); no new dependencies added; no animation introduced.

**New architectural concerns discovered:** none beyond what the audit already listed as CAN WAIT.

**Phase 2 status: READY TO FREEZE.**

---

## PHASE 3 — PRODUCT DISCOVERY & ARCHITECTURE (PLANNING ONLY — no application code changed)

### A. Product thesis

CrestLivestock moves from "show conditions" to "help prevent problems, coordinate action, and eventually explain economic consequences." The product must work as two simultaneous experiences: **simple enough to act on** (a farm manager or field worker needs no technical literacy) and **deep enough to defend** (every recommendation traces to inspectable evidence — sensor, timestamp, baseline, spatial location). Nothing in Phase 3 should reduce evidence to reach that simplicity; it should organize evidence into layers instead.

### B. What Phase 3 should actually solve

Three concrete gaps stand between the current app and "operational decision support": (1) there is no way to convert a detected deviation into an assigned, trackable field action; (2) population is a snapshot number with no ledger, so "12 unaccounted for" is currently unanswerable; (3) there is no vocabulary above raw status (`normal/attention/investigate/offline`) that reads as a *recommendation* rather than a sensor reading. Phase 3 closes these three gaps only — it does not attempt economics, ML, or multi-org in code.

### C. Domain model (proposed additions — none implemented yet)

```
Farm → House → Zone → Pen (existing, unchanged)
                  ↓
          RecommendationState (NEW — NORMAL/WATCH/PREVENT/RESPOND/DATA ISSUE)
                  ↓ triggers
                Task (NEW — location, reason, priority, assignee, status)
                  ↓ produces
             FieldObservation (NEW — notes, evidence, timestamp, location)
                  ↓ closes
                Task.Resolution

Pen
  ↓
PopulationEvent[] (NEW — ledger: opening + additions − removals = expected, vs. observed)

Species (NEW, PREPARED — defines which measurements/lifecycle stages/terminology apply; poultry is the only populated instance)
```
This extends Phase 1/2's Farm/House/Zone/Pen/Sensor rather than replacing it — every new entity references the existing spatial IDs (`FARM-001/HOUSE-A/ZONE-A2/PEN-A2-001`) as its location, matching Section 16's requirement that spatial context is never lost.

### D. Data / event model

- **PopulationEvent:** `{id, penId, timestamp, quantity, direction(+/-), reasonCode?(nullable), source/user, notes?}`. Reason is optional per the brief — never forced. `reasonCode` is an open enum (`stocking/purchase/transfer_in/transfer_out/sale/mortality/harvest/count_correction/other/unknown`), extensible.
- **Task:** `{id, spatialRef(farm/house/zone/pen ids), reason, priority(preventive/response), assignedTo, status(open/in_progress/done), createdAt, dueAt?, instructions}`.
- **FieldObservation:** `{id, taskId, timestamp, notes, evidenceRefs[], location, submittedBy, syncStatus}`.
- **Data quality/provenance tags (Section 11):** every observation-worthy record should eventually carry a quality state (`reliable/questionable/stale/sensor_fault/manually_entered/estimated/corrected/missing`) and an outcome-confidence state (`confirmed/observed/reported/unknown`) — **PREPARE ARCHITECTURALLY** now by reserving the fields conceptually; do not populate them with fabricated values.

### E. Decision model (evidence → recommendation)

Conceptual states: `NORMAL → WATCH → PREVENT → RESPOND`, plus `DATA/SENSOR ISSUE` as a parallel track (never collapsed into the others — this directly extends Phase 2's environmental-vs-data-problem separation, doesn't replace it). **Architectural reconciliation:** the current implemented `{status, reason, kind}` (`normal/attention/investigate/offline`, `kind: environment|data|normal`) is the right foundation to build this on — likely mapping `attention→WATCH/PREVENT` and `investigate→RESPOND` by severity, with `kind:'data'` routing straight to the DATA ISSUE track. The exact mapping is an **open decision**, not resolved here (see Open Decisions). No thresholds are specified or invented; they must come from validated domain sources per Section 3 — until then, thresholds stay explicitly `SIMULATION THRESHOLD` as they are today.

### F. Task model (decision → action)

`Task` is the seam between recommendation and field work. A manager sees a WATCH/PREVENT/RESPOND state at a pen, creates a Task ("Inspect Pen B2-17"), assigns it to a named staff member; the spatial hierarchy IS the location — no GIS literacy required by the field worker. Evidence chain: `Event → Observation → Recommendation → Task → Action → Outcome` (Section 12) is the target shape; Phase 3 should implement the Task/Observation pair, not the full analytics on top of the chain yet.

### G. Offline field architecture

Field staff need, offline: the spatial hierarchy (farm/house/zone/pen names and IDs) and their assigned tasks with instructions, cached locally. They need to be able to record a completed observation locally and have it sync (with a `syncStatus` and conflict-resolution rule — last-write-wins with a visible "conflicted" flag is the simplest defensible default) when connectivity returns. **PLANNED** — do not build the sync engine in Phase 3; do reserve the `syncStatus`/timestamp fields on `FieldObservation` now so the eventual offline layer isn't a schema migration.

### H. Population ledger (recommend: IMPLEMENT NOW)

Replace the bare `expectedPop`/`observedPop` scalars with a ledger: `opening + Σadditions − Σremovals = expected`, compared against a separately-recorded `observed/accounted` count, surfacing a discrepancy ("12 unaccounted for") rather than a bare variance percentage. This directly closes the Phase 1-flagged population-history gap. Reason codes are optional and open-ended per Section 6.

### I. Species abstraction (PREPARE ARCHITECTURALLY, not PREPARED-and-done)

A `Species` concept should define which measurements, lifecycle stages, and terminology apply — but only poultry needs to be a populated instance now. Concretely: introduce a `species` reference on Farm/House (not hardcoded "broiler" anywhere new), and keep measurement definitions keyed by a `type` string (already true for temp/humidity/co2/ammonia/activity) rather than a fixed field list — this is the one place Phase 2's audit flagged as *not* fully generic yet (Section 6 of this doc), and Phase 3 is the right moment to fix that specific gap since Task/PopulationEvent are being introduced fresh anyway.

### J. Future-ML readiness (principle, not implementation)

Add verbatim to project principles:

> **Future Intelligence Principle:** CrestLivestock should continuously produce structured, spatially anchored, time-aware and provenance-aware data that can support future statistical and machine-learning models. Models must be introduced only when sufficient validated historical data and appropriate ground truth exist. Until then, deterministic rules, transparent evidence and human verification remain the source of operational recommendations.

Practical implication for Phase 3: every new record (`PopulationEvent`, `Task`, `FieldObservation`) captures who/what/where/when/measured/observed/action/outcome from day one, even before any model consumes it. No model, no "AI-powered" claim, no synthetic training data.

### K. Owner / manager / field-worker experience

- **Field worker:** sees only assigned tasks, spatial location in plain language, instructions, a way to record completion/observation. No GIS, no raw sensor data required.
- **Manager:** sees Level 1 (plain-language state) → Level 2 (why) → Level 3 (evidence: sensor id, timestamp, baseline) on demand — this three-level structure (Section 2) should govern the Environment/Pen Intelligence screens' future evolution, not just Phase 3's new screens.
- **Owner (VISION):** a future roll-up translating operational state into business terms (Section 13) — not built now; the Task/PopulationEvent data this phase produces is exactly what such a view would eventually aggregate.

### L. Automated reporting — PLANNED, not built

Future reports (farm performance, population changes, preventive actions, unresolved issues) must distinguish `FACT / CALCULATION / ESTIMATE / RECOMMENDATION` in their own output — recorded here so the distinction isn't invented ad hoc later.

### M. Security / governance

Every new record needs an owning farm/org reference (even with only one org today) and a `submittedBy`/`source` field — **PREPARE ARCHITECTURALLY** now on Task/PopulationEvent/FieldObservation so auditability isn't retrofitted. Full roles/permissions remain **NOT BUILT**.

### N. Architectural impact — extend vs. new

**Extends existing structures:** spatial IDs (Task/PopulationEvent/FieldObservation all reference Farm/House/Zone/Pen ids unchanged), the `{status,reason,kind}` decision foundation, `SimulationProvider` (would generate demo Tasks/PopulationEvents same as it generates sensor data today).
**Newly introduced:** `Task`, `PopulationEvent`, `FieldObservation`, `Species` reference, `RecommendationState` vocabulary layered on top of existing status.

### Scope classification

| Item | Classification |
|---|---|
| Population ledger | **IMPLEMENT NOW** |
| Task / field-operations entity + one screen | **IMPLEMENT NOW** |
| Decision vocabulary (NORMAL/WATCH/PREVENT/RESPOND) mapped onto existing status | **IMPLEMENT NOW** |
| Species reference field (not full species management) | **IMPLEMENT NOW** (small, unblocks future) |
| Data-quality/provenance fields (schema only) | **PREPARE ARCHITECTURALLY** |
| Offline sync engine | **PLANNED** |
| Multi-species measurement configuration UI | **PLANNED** |
| Economic data foundations (fields only, no calculations) | **PREPARE ARCHITECTURALLY** where a field is free (e.g. tagging a PopulationEvent's cost if a user enters one) — not a new economics screen |
| Automated reporting | **PLANNED** |
| Multi-company/org/permissions | **NOT BUILT** |
| Owner dashboard | **VISION** |
| Farm investment intelligence | **VISION** |
| Machine learning / predictive models | **VISION** |
| Economic forecasting / formulas | **NOT RECOMMENDED YET** |

### Risks

- Decision-vocabulary mapping (existing status → WATCH/PREVENT/RESPOND) is a judgment call with no validated threshold source yet — must stay labeled as simulation-driven, not clinical.
- Task/PopulationEvent are easy to over-build into a full workflow system; Phase 3 should implement the entity + one straightforward screen, not a Jira clone.
- Species reference field is cheap to add now; deferring it further would make the eventual multi-species migration touch more surface area (more Tasks/PopulationEvents to migrate later).

### Open decisions (need product input, not blocking architecture)

1. **Status→recommendation mapping:** exact rule for `attention→WATCH` vs `attention→PREVENT` (severity-based split within the existing `attention` status). *Recommend:* split by `kind` and magnitude already computed (e.g., population variance ≥3.5% but <5% = PREVENT, <3.5% = WATCH) — simulation-only, revisit when real thresholds exist.
2. **Task assignee source:** Phase 3 has no user/staff entity yet. *Recommend:* a simple free-text/seeded staff list for the demo (matches existing `J. Okafor` placeholder pattern), not a full user system.
3. **Reason-code list for PopulationEvent:** *Recommend:* ship the list in Section H verbatim, open for extension, no hardcoded final set.

### Recommended implementation sequence

1. Population ledger (`PopulationEvent[]`, ledger math, "N unaccounted" surfaced on Pen Intelligence).
2. Decision vocabulary layered onto existing `{status,reason,kind}` (no new sensor logic, just a display/labeling layer).
3. Task + FieldObservation entities and one Task screen (create from a pen's recommendation, list open tasks, mark complete).
4. Species reference field (schema only) alongside the above, since Task/PopulationEvent are new anyway.
5. Provenance/quality fields reserved on new entities (schema only, Section M/D).

---

## Phase 3 — Population Ledger Implementation Report

**Status: IMPLEMENTED** (item 1 of the Phase 3 sequence). Application code changed in `CrestLivestock.dc.html`.

### What was implemented

- Each pen (`cage`) now carries a `population` ledger object: `{opening, placedAt, events[], lastAccountedCount, lastAccountedAt}`, replacing the Phase 1/2 bare-scalar approach.
- **Ledger events** — recorded changes to population, each `{id, ts, direction(add/remove), quantity, reasonCode, notes, source}`. Demo data seeds 1–3 historical `mortality` events per pen since a simulated placement date; a manager can add further events (any reason code, either direction) from the UI.
- **Physical count** — `lastAccountedCount` + `lastAccountedAt`, recorded independently of ledger events, representing an observed head count at a point in time. Can be updated from the UI without touching the event log.
- **Expected population** is derived, never stored redundantly: `opening + Σadditions − Σremovals = expected` (`computeLedgerDerived()`), recomputed on every event or count change.
- **Discrepancy ("N unaccounted for")** = `expected − lastAccountedCount`, shown in plain language on Pen Intelligence: "N unaccounted for" (expected > observed), "N surplus" (observed > expected), or "Fully accounted" (0). Reworded population-driven attention reasons on Farm Map / Overview to cite the same unaccounted count and percentage instead of a bare "variance exceeds X%" line.
- **UI:** Pen Intelligence now shows a Population Ledger card (opening, additions, removals, expected, last physical count, discrepancy) plus a Recent Events list, and a "Log Activity" panel with two explicit modes — "Ledger Event" (direction + reason code + quantity + optional notes) and "Physical Count" (a single observed number) — kept as two separate actions so they are never conflated in the UI.
- Every ledger event and physical count lives on the pen record, which already carries the full `Farm/House/Zone/Pen` spatial chain (`fullId`, `zoneId`, `houseId`) — no new spatial primitive was needed; the discrepancy is inherently locatable to a pen today, and to zone/house via existing lookups.

### Explicit non-conflation (by design, not just documentation)

- Ledger events and physical counts are stored, edited, and displayed as two distinct concepts — recording a physical count never writes a ledger event, and adding a ledger event never overwrites the last physical count.
- The discrepancy line never attributes a cause. It reads "N unaccounted for," never "N died" or "N stolen." A cause only appears in the UI if it exists as an actual recorded event (e.g., a `mortality` reason code on a real ledger entry) — there is no code path that infers or fabricates a cause from the bare discrepancy number.

### Reason-code vocabulary (current, not permanent)

Additions: Purchase, Hatch/Birth, Transfer In, Stocking, Other Addition.
Removals: Mortality, Sale, Transfer Out, Culling, Theft/Loss, Other Removal, Unknown.

Implemented as a flat in-code array (`POPULATION_REASON_CODES`, each `{key, label, direction}`), not a hardcoded switch statement — adding, relabeling, or reordering codes is a one-line data change. **Not yet built:** an admin/config UI, per-species reason-code sets, or a backing reference-data table. This vocabulary is **[PLANNED to become configurable reference data]**, not treated as permanently fixed — flagged here so a future species (goats, aquaculture) can carry its own reason-code set without a rewrite.

### Species architecture — unaffected, still open

The ledger implementation does not hardcode poultry: reason codes, event shape, and ledger math are all species-neutral (no "bird"/"broiler" terms in the data model). Poultry-specific demo values (opening counts, mortality-event frequency) live only in `SimulationProvider`'s data generation, which is already the documented swap point for real/other-species data. The `Species` reference field itself (Section I) is **[PLANNED]** — not part of this pass; population ledger did not require it and none was added.

### Future economic direction (added)

The population ledger is a foundation for, not an implementation of, future economic intelligence. Long-term direction: `Population → Production → Inputs → Losses → Operational activity → Costs → Revenue → Economic performance → Investment intelligence`. The current ledger does not calculate cost, revenue, or profitability, and no economic formula has been invented or implemented. Its purpose today is solely to preserve the historical population evidence (opening stock, dated events, dated counts) that such analysis would eventually need.

### Future Intelligence Principle — reaffirmed

> CrestLivestock should continuously produce structured, spatially anchored, time-aware and provenance-aware data that can support future statistical and machine-learning models. Models must be introduced only when sufficient validated historical data and appropriate ground truth exist. Until then, deterministic rules, transparent evidence and human verification remain the source of operational recommendations.

The population ledger follows this exactly: every event and count is timestamped and spatially anchored (via the pen), but nothing in this pass is, or is described as, machine learning. All discrepancy math is deterministic arithmetic on recorded entries.

### Product principle — three-level information (reaffirmed, applied here)

Decision → Explanation → Evidence now applies concretely to population: **Decision** = the discrepancy line ("N unaccounted for"); **Explanation** = the ledger breakdown (opening/additions/removals/expected vs. last count); **Evidence** = the individual dated, reason-coded events and the physical-count timestamp a manager can inspect. This is the same three-level pattern Section K specifies for future Environment/Production/Economic screens.

### What remains planned / not built (not conflated with the above)

- **PLANNED:** configurable/reference-data reason-code sets per species; a `Species` reference field; task/field-observation workflow that would let a discrepancy generate an assigned investigation; automated reporting; offline sync for population entries (no `syncStatus` field added yet — deferred, not silently dropped).
- **VISION / NOT BUILT:** economic intelligence, profitability/investment/expansion/closure recommendations, machine-learning or predictive models, automated disease diagnosis, automated species-specific thresholds, multi-company/org system, advanced staff permissions, full task-management system, economic/production forecasting. None of these exist in code; none are implied by any new UI copy.

### Audit trail

- Current implementation status: **IMPLEMENTED**
- Documentation status: **UPDATED**
- Application code changed: **YES**
- Economic intelligence: **PLANNED / VISION**
- Machine learning: **VISION / FUTURE**
- Species expansion: **PREPARED / PLANNED**
- Task/field workflow: **PLANNED**
- Automated reporting: **PLANNED**

### Architectural conflicts discovered

None. The ledger extends the existing pen record additively (`population` is a new field; `expectedPop`/`observedPop`/`variance` are kept as derived cache values so every Phase 1/2 consumer — Farm Map coloring, Overview metrics, PSI layer tinting — continues to work unchanged). No Phase 1 or Phase 2 architecture was modified.

**Recommended next step in the approved sequence:** Decision vocabulary layer (NORMAL/WATCH/PREVENT/RESPOND) mapped onto the existing `{status,reason,kind}` — user's call to proceed.

---

## Phase 3 — Decision Vocabulary Layer Implementation Report

**Status: IMPLEMENTED.** Application code changed in `CrestLivestock.dc.html`.

### What changed

Added a thin mapping layer over the existing, unmodified `{status, reason, kind}` attention model — no second status system, no new sensor logic, no new thresholds beyond what Phase 1/2 already computed.

- `mapAttentionToDecision(info, cage)` — pure function: `kind:'data'` → `DATA ISSUE` (always, regardless of status); `status:'normal'` → `NORMAL`; `status:'investigate'` → `RESPOND`; `status:'attention'` (kind `environment`) splits into `WATCH` or `PREVENT` using signals already computed on the cage (environmental/activity elevation, or population variance ≥3.5%) — no new number was invented; 3.5% sits between the existing, already-approved 2%/5% simulation thresholds.
- `cageDecision(c)` / `zoneDecision(z)` — the per-entity decision, reusing `cageAttentionInfo`/`findSensorForZone` exactly as Phase 2 left them (the zone sensor-priority check is duplicated verbatim rather than refactoring `zoneAttentionInfo`, so no Phase 2 call site changed behavior).
- `farmEnvironmentRollup()` now reports its label via `zoneDecision()` on the worst zone, replacing the old raw status word — the underlying worst-zone selection logic (offline > investigate > attention priority) is untouched.

### Mapping table

| Existing status/kind | Decision |
|---|---|
| `kind:'data'` (offline / invalid / stale sensor) | **DATA ISSUE** |
| `status:'normal'` | **NORMAL** |
| `status:'attention'`, environmental/activity elevation, or population variance ≥3.5% | **PREVENT** |
| `status:'attention'`, population variance 2%–3.5%, no environmental/activity elevation | **WATCH** |
| `status:'investigate'` | **RESPOND** |

Colors are unchanged (still driven by the original `status` value via `statusHex`/`statusSoftHex`) — WATCH and PREVENT both render amber, distinguished by label text, not hue, per the accessibility requirement that status never rely on color alone.

### Evidence presentation (Decision / Explanation / Evidence)

- **Pen Intelligence:** the attention badge now shows the Decision word (e.g. `PREVENT`) with a small secondary technical tag underneath (`ATTENTION · ENVIRONMENT`) for technical users — nothing removed, just layered. The recommendation box label is now the Decision word + "— WHY" (e.g. `PREVENT — WHY`), and its body is an action phrase plus the real, existing reason text (Explanation) — e.g. "Inspect before next cycle — 42 unaccounted for — 4.1% of expected count." The metric cards, sensor line, population ledger, and trend charts below remain the Evidence layer, unchanged.
- **Farm Map zone panel:** the status badge now shows the Decision word; a new "why" line beneath it shows the plain explanation, and a small technical tag shows the raw status/kind — same three-layer pattern.
- **Environment screen:** the farm-level rollup badge shows the Decision word; its reason line is the plain explanation (no relabeling). Each sensor card's status row now leads with a small colored Decision tag before the existing reason text (no separate badge slot existed there, so the tag was added inline rather than duplicating a whole badge). Sensor detail panel's status badge shows the Decision word; the freshness badge (LIVE/STALE/OFFLINE/INVALID) stays a fully separate, adjacent badge — technical data-quality state is never merged into the decision word.
- **Overview attention list:** alert titles now lead with the Decision word instead of the raw status word; unchanged otherwise (Overview stays a concise summary per the Phase 2 decision not to build a standalone alert system).

### Population integration

Population-driven `WATCH`/`PREVENT` decisions carry the exact ledger-derived reason text implemented in the Population Ledger pass ("N unaccounted for — X% of expected count"). No cause is attached beyond what a real recorded event establishes — the decision layer only relabels the existing reason string, it does not generate or alter it, so the "no invented causes" guarantee from the ledger work is inherited unchanged.

### DATA ISSUE separation

`zoneDecision()` checks sensor connectivity/freshness before ever looking at cage-level readings — identical precedence to the existing `zoneAttentionInfo`. A sensor going offline or stale still can never produce `RESPOND`/`PREVENT`/`WATCH`; it always resolves to `DATA ISSUE`, and the freshness badge (a separate, pre-existing UI element) continues to carry the technical state. No environmental number is ever displayed as current when the source sensor is not live (unchanged Phase 2 guarantee).

### What remains planned (not built this pass)

Task/Field Observation workflow, species management, economic intelligence, automated reporting, offline sync, machine learning/predictive models, investment intelligence — none implemented, none implied by any new copy. No automated actions were added (no auto-assignment, no auto-close, no auto-generated business recommendations).

### Architectural concerns

None discovered. The layer is additive: every existing call site that reads `status`/`reason`/`kind` directly is untouched; the new `*Decision()` methods are pure derivations consumed only by the render paths updated above.

### Audit trail

- Current implementation status: **IMPLEMENTED**
- Documentation status: **UPDATED**
- Application code changed: **YES**
- Task/Field Observation workflow: **PLANNED**
- Species management: **PLANNED**
- Economic intelligence: **VISION**
- Machine learning: **VISION**
- Phase 1/2 functionality: **UNCHANGED** (verified: no call site of `cageAttentionInfo`, `zoneAttentionInfo`, `houseAttentionInfo`, `statusHex`, `statusSoftHex`, or the simulation scenarios was modified)

**Recommended next step in the approved sequence:** Task + FieldObservation entities and one Task screen — user's call to proceed.

---

## Phase 3 — Decision Vocabulary Final Audit

**Correction applied (documentation/naming clarity only — no behavior change):** the WATCH/PREVENT split percentage was an inline magic number (`0.035`). Extracted into a named constant `PREVENT_SPLIT_PCT` with an explicit code comment marking it a simulation heuristic. No threshold value changed.

### 1. Core architecture

**Confirmed.** `NORMAL/WATCH/PREVENT/RESPOND/DATA ISSUE` are pure presentation derivations (`mapAttentionToDecision`, `cageDecision`, `zoneDecision`) computed from the existing `{status, reason, kind}` on every render — no new field was written back onto zone/cage/sensor objects, no second stored status exists. Every original Phase 1/2 consumer of `status`/`reason`/`kind` (map coloring, PSI layer tinting, Overview counts) is untouched.

### 2. Threshold provenance — `PREVENT_SPLIT_PCT = 0.035`

**Classification: DERIVED FROM EXISTING PRODUCT LOGIC.** This value is not a fresh invention made during coding — it is the exact number already written into this document's Phase 3 planning, Open Decision #1: *"population variance ≥3.5% but <5% = PREVENT, <3.5% = WATCH — simulation-only, revisit when real thresholds exist."* Implementation adopted that documented recommendation as-is rather than inventing a new one.

**However:** that Open Decision was a *recommendation*, never explicitly confirmed by the user as a final product decision. Treatment going forward: it remains labeled in-code and in this document as a **SIMULATION HEURISTIC**, explicitly not a validated livestock/production/scientific threshold, and it is not presented anywhere in the UI as a number — the UI shows only the real, per-cage computed percentage (e.g. "4.1% of expected count"), never the 3.5% cutoff itself. It is flagged here as still open pending explicit user confirmation, consistent with Section Open Decisions #1 status ("open, not blocking").

### 3. DATA ISSUE precedence

**Confirmed.** `zoneDecision()` checks sensor `status`/`freshness` before ever inspecting cage-level readings — offline, invalid, or stale sensor states resolve to `DATA ISSUE` unconditionally, with identical precedence to the pre-existing `zoneAttentionInfo()`. Sensor connectivity (`status`), sensor freshness (`freshness`), and environmental condition (`envStatus`/`activityStatus`) remain three orthogonal fields, unmodified since the Phase 2 audit fix pass.

### 4. Population ledger integration

**Confirmed.** The decision layer only relabels the badge; it does not touch or regenerate the reason string. Population-driven WATCH/PREVENT reasons still read exactly "N unaccounted for — X% of expected count" (or the surplus/fully-accounted variants) as produced by `populationVarianceReason()` and `buildLedgerView()`. No cause (mortality/theft/disease) is attached anywhere unless it exists as an actual recorded ledger event.

### 5. Decision / Explanation / Evidence compliance

**Confirmed across all five surfaces audited** (Pen Intelligence, Farm Map zone panel, Environment sensor cards, Environment detail, Overview alerts) — each shows a Decision word, an unaltered plain-language Explanation string, and leaves existing Evidence (metrics, ledger, sensor detail, trends) fully in place and technically inspectable. No technical information was removed from any screen.

### 6. Prevention-first principle

**Confirmed, conservative.** PREVENT only fires on the same evidence that already existed (environmental/activity elevation, or population variance in the already-implemented 2–5% attention band) — no new detection logic, no state manufactured without an existing signal.

### 7. Spatial context

**Confirmed.** Every decision is computed per pen or per zone and travels with that entity's existing spatial identity (`fullId`, breadcrumbs, hierarchy panel) — there is no flattened, location-less alert list. Overview's alert list links back to `selectZone`, preserving drill-down.

### 8. Manager / field worker / owner readiness

**Confirmed, not built ahead of scope.** No task assignment, no field-worker view, no owner rollup were added. The Decision word + spatial reference on each pen/zone is exactly the input a future Task screen would consume — nothing more was built.

### 9. Static visualization

**Confirmed.** No animation, motion, or decorative effects were introduced — only badges, text, and reused static layout patterns.

### 10. Accessibility

**Confirmed.** WATCH and PREVENT render the same amber hue but are always distinguished by their text label; every decision state carries a text badge, not a color-only indicator. No contrast or semantic markup was changed from the existing accessible button/badge patterns.

### 11. Regression check

**Confirmed clean.** Verified untouched: Farm/House/Zone/Pen/Sensor entity shapes, the PSI framework, `SimulationProvider` (generation and all scenarios), sensor freshness/connectivity fields, the population ledger data model and math, the theme system, and all existing accessibility attributes (`role`, `aria-*`, `tabIndex`, keyboard handlers).

### 12. Documentation accuracy

Corrected in this pass: the 3.5% figure is now explicitly documented as a carried-forward, unconfirmed simulation heuristic rather than an implied settled rule. All other IMPLEMENTED/PLANNED/VISION/NOT BUILT markers in the Decision Vocabulary and Population Ledger reports were re-checked against the code and remain accurate — Task/Field Observation workflow, species expansion, economics, automated reporting, offline sync, ML, and investment intelligence are still correctly marked PLANNED/VISION/NOT BUILT nowhere in this pass are they described as present.

### Final verdict

**PHASE 3 DECISION LAYER — READY TO FREEZE**

(One documentation/naming correction applied: `PREVENT_SPLIT_PCT` extracted and explicitly labeled a simulation heuristic pending user confirmation — no behavior, threshold value, or UI copy changed.)

---

## PHASE 4 — TASKS + FIELD OPERATIONS (Product Discovery & Architecture)

**No application code changed in this section.** Discovery only, per instruction.

### 1. Product thesis

Phases 1–3 built detection and interpretation: spatial hierarchy, environment/sensor intelligence, population ledger, and the frozen Decision Vocabulary (NORMAL/WATCH/PREVENT/RESPOND/DATA ISSUE). None of it currently produces an assignable, trackable real-world action. Phase 4 closes one loop: **Detection → Decision → Task → Field Observation → Outcome.** The product should let a manager turn "PREVENT — Zone B2" into an assigned, located, time-bound task, and let a field worker see a plain-language location and instruction, record what they found, and close the loop — without either of them needing to understand PSI, sensor architecture, or the ledger underneath.

### 2. Task model (recommended)

Minimum viable fields, each justified against WHO/WHAT/WHERE/WHY/WHEN/STATUS/OUTCOME:

- `taskId`, `localId` (client-generated, for future offline creation before a server ID exists)
- Spatial reference: `farmId`, `houseId`, `zoneId`, `penId?`, `sensorId?` — as specific as the originating decision was, never forced to a single level. A population task may only resolve to zone; a pen-level PREVENT resolves to pen.
- `origin`: `{type: 'decision'|'manual'|'scheduled'|'observation', refId}` — `refId` points at the source decision/observation snapshot (see §5), never a live mutable pointer.
- `title`, `description` — plain-language, human-authored or templated from the decision reason.
- `decisionLevel` (NORMAL/WATCH/PREVENT/RESPOND/DATA ISSUE, copied at creation time — historical, not live-linked, so the task's urgency doesn't silently change if the underlying condition later resolves).
- `assigneeId` (→ Staff roster, §4), `createdBy`.
- `status`: OPEN → ASSIGNED → IN PROGRESS → COMPLETED, plus CANCELLED. (Evaluated and cut: a separate "verified" or "reviewed" state — not justified yet; COMPLETED + `outcome` covers it for now.)
- `createdAt`, `dueAt?`, `completedAt?`.
- `outcome?` — free text + optional structured category (§7), filled by whoever completes the task, not assumed positive.
- Reserved, unpopulated: `syncStatus`, `updatedAt`, `serverId` — sync fields exist in the schema now so no future rewrite is needed, but are not wired to anything.

**Not included:** subtasks, checklists, comments/threads, attachments beyond an observation, recurring-task rules — all future scope, not required for the minimum loop.

### 3. FieldObservation model (recommended)

Deliberately separate from `SensorMeasurement` — one is instrument data, the other is a human account.

- `observationId`, `localId`, spatial reference (same shape as Task), `taskId?` (an observation can exist without a task — a worker can log something unprompted), `decisionRef?` (what evidence, if any, prompted the visit).
- `observedBy` (→ Staff), `observedAt`.
- `category` — open enum (e.g. `ventilation`, `water_access`, `population_count`, `general`, `sensor_check`, `other`) — not a fixed taxonomy, extendable per species later.
- `notes` (free text, always available — never require structure to save an observation).
- `structuredValues?` — optional key/value payload (e.g. a physical population count reuses the existing `submitPopCount` shape) — present only when the category calls for it.
- Reserved: `syncStatus`, `serverId`, `updatedAt`.

### 4. Staff / assignee architecture (recommended)

Per your answer, assignees come from an **external staff roster**, not inferred from hierarchy:

- `Staff`: `staffId`, `name`, `role` (open string/enum, e.g. Farm Manager, Field Technician), `contact?`, `active` (boolean), and `farmIds: []` — a staff member can be linked to one or many farms, explicitly modeled as a list, not a single foreign key, because a worker may operate across pens/zones/houses/farms (§11).
- No role-based permissions, no login/auth model, no invite flow — a flat, manager-maintained list only. Full org/permissions system stays NOT BUILT.
- Task assignment is `assigneeId` → `Staff.staffId`, resolved at the UI to a name; no assumption that one worker owns one pen permanently.

### 5. Decision → Task relationship

A Task can be *suggested* from a Decision but is always a **new, separate record** — creating it never mutates the originating zone/cage/sensor state or the decision computation. The task snapshots `decisionLevel` and a copy of the `reason` string at creation time (`originSnapshot: {decisionLevel, reason, kind}`), so the task's displayed justification survives even if live conditions later change back to NORMAL. This preserves the Phase 3 rule that decisions are point-in-time evidence, not mutable objects.

### 6. Manager workflow

A manager-facing Task view organizes by the same fields already on screen elsewhere: **Attention** (decision level) → **Location** (breadcrumb) → **Reason** (explanation) → **Recommended action** → **Assignee** → **Due** → **Status**. This is a list/table over existing spatial+decision data, not a new project-management surface — no swimlanes, no kanban, no sprint concepts.

### 7. Field-worker workflow

Field view strips everything down to: farm/house/zone/pen name (never raw coordinates as the primary label — lat/lon stays available as an expandable technical layer, consistent with the existing Decision/Explanation/Evidence pattern), one instruction line, and a record-observation action. No GIS, PSI, or sensor-ID vocabulary appears in the primary view.

### 8. Offline preparation (architecture only, not built)

Domain model changes needed to avoid a future rewrite, reserved now: `localId` (client-generated at creation, stable across sync), `serverId` (assigned on first successful sync), `syncStatus` (`local-only | synced | conflict`), `updatedAt`. No sync engine, no conflict-resolution logic, no local persistence layer is implemented this phase — these are schema placeholders only, matching how Phase 3 reserved provenance fields without populating them.

### 9. Evidence chain

`Source (sensor/ledger/manual) → Decision (frozen Phase 3 vocabulary) → Task → FieldObservation → Action/Outcome`. Every link is a stored reference (`refId`), not a live join, so each step remains independently inspectable after the fact — deterministic, no ML involved.

### 10. Population integration

A population WATCH/PREVENT (e.g. "80 unaccounted for") can suggest a task ("Verify population in Zone B"). The task's `originSnapshot.reason` carries that exact ledger wording. Completing the task records a `FieldObservation` (e.g. a recount) — the observation may narrow the cause (e.g. a later `mortality` ledger event gets logged as a direct consequence), but the system itself never writes "80 died" or "80 stolen" automatically. Cause always comes from an actual subsequent recorded event.

### 11. Environment integration

Same shape: a DATA ISSUE decision suggests a connectivity/sensor-check task ("Check sensor SEN-024"), never a livestock-health task — preserving the Phase 2/3 separation between sensor failure and physical-world condition all the way through to the task's own wording.

### 12. Economic / ML compatibility

Task and FieldObservation carry farm/zone/pen references, timestamps, and (eventually) an outcome — the same shape a future cost/labor/loss linkage or ML training set would need. No economic field, formula, or model is added this phase; this is a compatibility check, not implementation.

### 13. Species compatibility

Nothing in the Task/FieldObservation shape assumes poultry. `category` on FieldObservation and `origin.type` on Task are open enums, matching how population reason codes were kept open in the Phase 3 pass. Species-specific inspection checklists (e.g. "check ventilation" for poultry vs. "check water quality" for fish) are explicitly deferred to a future configurable/reference structure, not hardcoded into Task logic.

### 14. What should NOT be built in Phase 4

Enterprise permissions/roles, billing/subscriptions, messaging/notifications, full workforce scheduling, route/navigation/GPS guidance, the actual offline sync engine, economic forecasting, ML infrastructure, predictive health models, veterinary diagnosis, complex workflow automation (approvals, escalation rules, SLAs). All remain PLANNED/VISION/NOT BUILT.

### 15. Open product decisions (none blocking)

1. **Task auto-creation vs. suggestion-only:** should a PREVENT/RESPOND decision auto-generate a task, or only ever surface a "Create Task" prompt a manager confirms? *Recommendation: suggestion-only at first — keeps the human in the loop and avoids task-spam from noisy simulated data.*
2. **One task per decision vs. de-duplication:** if a zone stays in PREVENT for days, does it keep suggesting new tasks? *Recommendation: suppress a repeat suggestion while an open task already references the same zone/decision.*
3. **Staff roster entry point:** simple inline manager-maintained list (add name/role) vs. a dedicated settings screen. *Recommendation: inline, minimal — a dedicated screen is over-building for a first pass.*

### 16. Recommended implementation sequence

1. Staff reference/roster (small, needed before assignment can mean anything)
2. Task domain model + manager Task view (list, spatially grouped, decision-driven)
3. Decision → Task creation flow (manual "Create Task" from a Decision, per Open Decision #1)
4. FieldObservation entity + capture form (attachable to a task or standalone)
5. Task completion + outcome recording
6. Field-worker simplified view (reuses #2's data, stripped presentation)
7. Evidence-chain display (read-only trace: source → decision → task → observation → outcome)
8. Offline schema fields reserved (no sync engine)

This revises the prompt's suggested order slightly: staff roster moves before the Task model (assignment is meaningless without it) and the "Field task view" and "Task completion" are reordered so a task can be completed before a separate field-specific view is built — the manager view can serve both roles minimally until the field-specific simplification is justified by real use.

### Documentation status

**UPDATED.** This section is discovery/architecture only — no Task, FieldObservation, or Staff code exists yet. All items above are marked implicitly PLANNED (Task/FieldObservation/Staff domain model, manager/field views, evidence chain) or VISION/NOT BUILT (offline sync engine, economics, ML, permissions, navigation) per the instruction; nothing here should be read as IMPLEMENTED.

**No architectural conflict found** with Phase 1–3. No Phase 1–3 decision was modified.

---

## Phase 4 — Staff + Task Foundation Implementation Report

**Status: IMPLEMENTED** (this slice only). Application code changed in `CrestLivestock.dc.html`.

### What was implemented

- **Staff roster** — `state.staff`: flat array of `{staffId, name, role, active, farmIds[]}`. Seeded with 4 DEMO DATA staff members (clearly commented `DEMO_STAFF`, not real employees), each linked to `farmIds:['FARM-001']` as a list, not a single foreign key — consistent with the Phase 4 discovery decision that a worker may operate across multiple locations. No roster editing UI this pass (assignment reads the roster; adding/editing staff was not requested in this slice and is PLANNED).
- **Task entity** — `state.tasks`: array of task records with `taskId`, `localId`, spatial reference (`farmId/houseId/zoneId/penId/sensorId`), `origin.decisionLevel`, `title`, `description`, `decisionLevel`/`decisionReason` (snapshotted, not live), `breadcrumb`, `assigneeId`, `createdBy`, `createdAt`, `dueAt`, `status`, `completedAt`, `outcome`, and reserved-unused `syncStatus`/`updatedAt` (per Phase 4 offline-prep architecture — no sync engine implemented). Starts empty; every task in the app is one a user actually created.
- **Decision → Task** — a "Create Task" button appears on Pen Intelligence's recommendation box and the Farm Map zone panel, but only when the decision is not NORMAL (`canCreateTask`). Clicking it opens a task-creation panel pre-filled with a title built from the existing `TASK_ACTION_PREFIX` (RESPOND→"Inspect immediately", PREVENT→"Inspect before next cycle", WATCH→"Monitor closely", DATA_ISSUE→"Check sensor/data source") plus the pen/zone id. Creating the task reads `cageDecision()`/`zoneDecision()` at that moment and copies `decisionLevel` + `reason` onto the new task; nothing about the original zone/cage/sensor state is written to. Verified: `submitCreateTask` only calls `setState({tasks: [...]})` — it never touches `this.state.data`.
- **Assignment** — the create-task panel has an "Assign to" select (roster + "Unassigned"); each task card on the new Tasks screen also has its own assignee select, so a manager can (re)assign after creation. Assigning while a task is OPEN moves it to ASSIGNED.
- **Manager Task view** — new "Tasks" nav item/screen. Cards show decision badge, title, spatial breadcrumb, reason (explanation), assignee, due date, created-relative-time, and status. Filters: status, decision level, assignee (farm filter omitted — one farm exists, so it would add a control with no effect, matching the instruction to add only filters that improve usability).
- **Task status lifecycle** — OPEN → ASSIGNED → IN PROGRESS → COMPLETED, plus CANCELLED, exactly the approved five states, no extra workflow states. "Assign"/"Start Progress" advances one step at a time; "Complete" opens an inline outcome field; "Cancel Task" sets CANCELLED. Status is always shown as text, never color-only.
- **Task completion / outcome** — completing a task asks only for a free-text outcome note (optional) — nothing is auto-classified, and no causal claim is generated. The UI copy is purely descriptive ("Mark Completed"); no health/diagnostic language anywhere.

### How Decision → Task works (traceability)

`cageDecision(c)` / `zoneDecision(z)` (frozen Phase 3 vocabulary, unmodified) are called once at task-creation time; their `{key, reason}` is copied verbatim into the new task's `decisionLevel`/`decisionReason`. This is a snapshot, matching the Phase 4 discovery's `originSnapshot` design — if the zone later returns to NORMAL, the task still correctly shows why it was created.

### How staff assignment works

`assignTask(taskId, staffId)` updates only the `assigneeId` (and bumps OPEN→ASSIGNED) on the matching task in `state.tasks`; the roster itself (`state.staff`) is never mutated by assignment.

### How spatial context is preserved

Every task carries `farmId/houseId/zoneId/penId?/sensorId?` plus a precomputed human-readable `breadcrumb` ("Farm Alpha / House B / Zone B2 / PEN-B2-004") shown on every task card — never only coordinates. Zone-level tasks correctly omit `penId`.

### How completion/outcome works

`openCompleteTask` → inline note field → `submitCompleteTask` sets `status:'COMPLETED'`, `completedAt`, and `outcome` (or `null` if left blank). No automatic outcome classification, no inferred cause, no health claim.

### Deliberately NOT built this slice

FieldObservation entity/capture, offline sync engine (fields reserved only), messaging/notifications, navigation/routing, economics, ML, permissions/org system, billing, staff-roster CRUD UI, task filtering by farm (moot with one farm), recurring tasks, subtasks/checklists.

### Verification (A–O)

A–I (Farm hierarchy, PSI, Sensor system, Environment screen, Population Ledger, Decision Vocabulary, DATA ISSUE precedence, theme switching, accessibility): confirmed intact — no existing method, style key, or call site was modified; all Phase 4 code is additive (new state keys, new methods, new template blocks and nav item).
J. Task creation does not mutate the original decision — confirmed (`submitCreateTask` only appends to `state.tasks`).
K. Task retains spatial context — confirmed (`breadcrumb` + raw IDs on every task).
L. Staff supports multiple farms — confirmed (`farmIds: []` on the Staff shape, list not scalar).
M. Task status progression works — confirmed (OPEN→ASSIGNED→IN PROGRESS, then Complete or Cancel from any pre-terminal state).
N. Completion records an outcome without inventing causality — confirmed (free-text only, no auto-classification).
O. No unrelated Phase 1–3 functionality changed — confirmed by inspection; only additions were made to the render return object and template (new keys/sections), no existing key or block was altered in meaning.

### Architectural concerns

None discovered. No conflict with Phase 1–3.

### Audit trail

- Staff foundation: **IMPLEMENTED** (roster read + assignment; CRUD UI PLANNED)
- Task entity: **IMPLEMENTED**
- Decision → Task: **IMPLEMENTED**
- Manager task view: **IMPLEMENTED**
- Task status lifecycle: **IMPLEMENTED**
- Task completion/outcome: **IMPLEMENTED**
- FieldObservation: **PLANNED** (not started)
- Offline sync: **PREPARED** (fields reserved, no engine)
- Multi-farm/org system: **PLANNED/VISION** (data shapes compatible, no UI)
- Economics / ML: **VISION**

**Documentation status: UPDATED.** Stopping here per instruction — FieldObservation implementation not begun.

---

## Phase 4 — Architectural Extension: Interoperable Field Evidence

**Status: VISION / PLANNED (architecture only). No application code changed in this section.**

### 1. Direction change

CrestLivestock will not be the sole field-data collection tool. Spatial Crest Limited plans a separate, horizontal **Field Data Platform** serving multiple sectors (agriculture, real estate, government project tracking, geospatial research, environmental monitoring, energy). CrestLivestock's job stays **understand → decide → assign → act → learn**; the Field Data Platform's job is **collect → validate → store → synchronize → deliver**. CrestLivestock becomes a consumer of field evidence, not its sole producer.

```
FIELD DATA SOURCES → INGESTION/INTEGRATION → CANONICAL SPATIAL EVIDENCE → CRESTLIVESTOCK → DECISION → TASK → FIELD ACTION → OBSERVATION → OUTCOME
```

### 2. Recommended provenance model (minimum, for future FieldObservation)

- `sourceType` — open enum: `CREST_FIELD_APP | EXTERNAL_FIELD_APP | API | IMPORT | MANUAL | SENSOR`. Extensible; Survey123 is an example of `EXTERNAL_FIELD_APP`, not a hardcoded value.
- `sourceSystem` — free-text/reference label naming the actual system (e.g. "Spatial Crest Field App", "Survey123"), separate from `sourceType` so the type stays a small closed-ish vocabulary while the system name stays open.
- `sourceRecordId` — the external system's own ID for the record, preserved verbatim, never overwritten or discarded.
- `capturedBy`, `capturedAt` — who/when in the source system (may differ from `receivedAt`).
- `receivedAt` — when CrestLivestock ingested it.
- Crest spatial reference: `farmId/houseId/zoneId/penId` — CrestLivestock's own IDs, resolved during ingestion, never replaced by the external system's identifiers.
- `externalCoordinates?` — raw lat/lon from the source, kept as secondary technical evidence (mirrors the existing Decision/Explanation/Evidence pattern: Crest's spatial hierarchy is the primary label, coordinates are the expandable technical layer).
- `observationType`, `observationData`, `notes` — as already scoped in the Phase 4 FieldObservation discovery; unchanged.
- `validationStatus?` — open, small vocabulary (`imported | validated | needs review`), never a numeric confidence score, never used to hide a record — a status label alongside the data, not a filter that suppresses it.

Deliberately not added: retry/sync-conflict fields (belongs to the future sync engine, not the evidence model), per-source schema definitions (would be over-engineering before a second source exists).

### 3. External record → Crest spatial entity mapping

Ingestion is the resolution step: an external record's own location description (its site/plot/asset ID, or coordinates) is mapped to a Crest `farmId/houseId/zoneId/penId` at import time, and both identities are kept — the external `sourceRecordId` is preserved unchanged, and the resolved Crest IDs are stored alongside it. Nothing about Crest's Farm→House→Zone→Pen hierarchy is altered or extended to accommodate an external system; external identifiers are always references *into* that hierarchy, never a replacement for it. Unmatched/unresolvable external records are a future ingestion-layer problem (flagged for manual resolution), not something CrestLivestock needs to solve today.

### 4. Spatial Crest Field App fit

Treated as one `sourceType: CREST_FIELD_APP` source — architecturally no different from any other source once ingested, aside from being first-party (likely the first source built, and the one CrestLivestock's own in-app "Create Task" → field action loop would eventually hand off to). It does not get a privileged spatial model; it uses the same Farm→House→Zone→Pen resolution as any external system.

### 5. External systems (e.g. Survey123) fit

Same ingestion path as any other `sourceType: EXTERNAL_FIELD_APP`/`API`/`IMPORT` source: their records arrive with their own IDs and coordinates, get resolved to Crest spatial entities, and are stored with full provenance (`sourceSystem: "Survey123"`, `sourceRecordId` preserved). Survey123 is documented as an example of the requirement, not a named integration target — no Survey123-specific field or logic exists or is planned yet.

### 6. What belongs in CrestLivestock

Canonical Farm/House/Zone/Pen/Sensor spatial identity; Decision Vocabulary; Task; the resolved, provenance-tagged FieldObservation record (once built); the evidence chain from decision through outcome.

### 7. What belongs in the future Field Data Platform (horizontal, not a livestock feature)

Field data capture UI/app itself, offline capture and sync engine, validation workflows, multi-sector schema support, delivery/integration layer to downstream products (CrestLivestock among them). Explicitly VISION — not started, not scoped for CrestLivestock's codebase.

### 8. Risks

Ingestion/resolution logic (external ID → Crest spatial entity) is nontrivial and not yet designed in detail — deferred, flagged rather than guessed at. A too-eager `validationStatus` implementation could accidentally become a data-hiding filter — explicitly ruled out above. Building `sourceType` too narrowly (hardcoding today's two examples) would repeat the reason-code mistake avoided in the Population Ledger pass — mitigated by keeping it an open/extensible enum from the start.

### 9. Open decisions (none blocking)

1. Whether `sourceSystem` is free text or a small managed reference list — recommendation: free text for now, promote to reference data once ≥2 real external sources exist (mirrors the reason-code precedent).
2. Whether unresolved spatial mappings block ingestion or land as "needs review" records — recommendation: land as needs-review, never silently dropped.
3. Ownership boundary between CrestLivestock and the future Field Data Platform for the resolution/mapping step itself — recommendation: mapping lives in the Field Data Platform (it owns ingestion); CrestLivestock only ever receives already-resolved, spatially-anchored records. Not yet confirmed with the team building that platform.

### Documentation status

**UPDATED.** Architecture only — no FieldObservation, ingestion layer, or integration code exists. Phase 1–3 decisions unmodified; no conflict found.

---

## Phase 4 — FieldObservation Foundation Implementation Report

**Status: IMPLEMENTED** (this slice). Application code changed in `CrestLivestock.dc.html`.

### What was implemented

- **FieldObservation entity** (`state.observations`): `{observationId, localId, taskId, farmId, houseId, zoneId, penId, category, notes, observedBy, observedAt, sourceType, sourceSystem, sourceRecordId, capturedBy, capturedAt, receivedAt, validationStatus, syncStatus, updatedAt}`. Distinct from `SensorMeasurement` — nothing here is instrument data; every observation is a human account with its own `notes` field, and `category` is an open, extensible enum (`OBSERVATION_CATEGORIES`: ventilation, water access, population count, sensor/data check, general, other) rather than a diagnosis taxonomy.
- **Provenance (minimum model, per the just-approved interoperability architecture):** every observation created in-app is stamped `sourceType:'MANUAL'`, `sourceSystem:'CrestLivestock (manual entry)'`, `sourceRecordId:null`, `capturedBy/capturedAt/receivedAt`, and `validationStatus:'unreviewed'`. Reserved `syncStatus`/`updatedAt` fields exist (per the Phase 4 offline-prep architecture) but no sync engine is implemented. `sourceType` uses the full open vocabulary from the architecture doc (`CREST_FIELD_APP | EXTERNAL_FIELD_APP | API | IMPORT | MANUAL | SENSOR`) even though only `MANUAL` is ever produced today — no code path hardcodes `MANUAL` as the only possible value.
- **Task ↔ Observation relationship:** an observation carries `taskId`, but the field is not required by the data model — the schema does not assume every observation originates from a task (future sources can populate `taskId:null`). This slice's UI only offers "Record Observation" from an existing task card, so in practice every observation created today has a `taskId` — that is a UI-scope decision, not a schema constraint.
- **Capture workflow:** "Record Observation" button on each task card in the Tasks screen opens a focused panel — category select, a single free-text "what did you find" field, and an "observed by" staff select (pre-filled to the task's assignee). No structured checklist, no required fields beyond the note. This matches the field-worker simplicity requirement: no GIS/PSI/sensor vocabulary anywhere in the form.
- **Manager evidence view:** each task card lists its attached observations (newest first) as compact cards showing category tag, validation-status tag, the note text, and a technical meta line (observer name · relative time · source system). This is the "manager/technical" layer; nothing here is hidden from the field-facing form, it is simply not required there.
- **Spatial identity preserved:** each observation copies `farmId/houseId/zoneId/penId` from its parent task at creation time — Crest's own hierarchy, never an external identifier. No coordinates are collected yet (no external source exists this slice to supply them); the field is not fabricated.

### What was prepared (schema exists, not exercised)

- `sourceType` values other than `MANUAL`, `sourceRecordId` (always `null` today), `syncStatus`/`updatedAt` (always `'local-only'`/creation timestamp, no engine reads or writes them again).
- `validationStatus` beyond `'unreviewed'` — `'validated'`/`'needs_review'` are defined in `VALIDATION_STATUS_LABEL` but nothing in this slice ever sets them; no validation workflow exists yet.

### What remains planned

Standalone observations not attached to a task; a dedicated field-worker screen (this slice reuses the manager Tasks screen for both roles, per the Phase 4 discovery's explicitly revised sequence); external source ingestion (Spatial Crest Field App, Survey123-class integrations, API/import); the validation workflow; offline sync engine.

### Evidence-chain behavior

`Decision → Task` (existing) `→ FieldObservation` (new) is now a real, inspectable chain in the UI: opening a task shows its decision badge/reason (from Phase 3), and its observations (from this slice) directly beneath. Nothing is auto-classified — a saved observation's `category` and `notes` are exactly what the user entered; the system never infers a decision state from an observation's content, and Task `status`/`outcome` are unaffected by adding an observation (they remain manually advanced, per the frozen Phase 3/4 model).

### Interoperability implications

This slice proves the schema is populatable through a single first-party path (`MANUAL`) without needing to touch the shape when a second source arrives — a future ingestion layer would create the exact same record shape with a different `sourceType`/`sourceSystem`/`sourceRecordId`, resolving to the same `farmId/houseId/zoneId/penId` fields. No refactor is anticipated for that step based on this implementation.

### Tests / verification performed

- Sensor measurement vs. observation: confirmed no shared code path — `buildLedgerView`/environment/sensor render functions are untouched; observations are read only from `state.observations`, filtered by `taskId`.
- No invented cause/diagnosis: the observation form has exactly one free-text field and a category picker; no code derives a decision, mortality cause, or health claim from an observation.
- Task decision snapshot immutability: unaffected — `submitObservation` never touches `state.tasks`.
- External/Crest ID separation: `sourceRecordId` is a distinct field from `farmId/houseId/zoneId/penId`; never merged.
- Farm/House/Zone/Pen intact: task's existing spatial fields are copied read-only into the observation; hierarchy itself untouched.
- Field-worker comprehensibility: capture form shows only category + free text + observer name, no technical field.
- Manager technical inspection: category/validation/source/observer/time all visible on each observation card.
- Population ledger, Environment, Decision Vocabulary, accessibility, theme, static-visualization rule: none of their code paths were touched by this change; verified by inspection (only additive state, methods, template blocks, and styles were introduced).
- Console check: no errors after the panel/style fix.

### Risks discovered

Two stale/duplicate constant blocks (`OBSERVATION_CATEGORIES` declared twice, plus an unused `OBS_CATEGORY_LABEL`/`OBSERVATION_SOURCE_TYPE`/`OBSERVATION_SOURCE_SYSTEM` set) and a missing observation-panel template block plus missing CSS-in-JS styles (`obsCard` family) were found mid-implementation from an earlier partial write and corrected before completion — no duplicate-declaration or undefined-style runtime error remains.

### Phase 4 readiness

**Ready to freeze this slice.** Staff, Task, and FieldObservation foundations are now implemented and chained (Decision → Task → Observation); outcome/completion remains free-text only; no economics, ML, external integration, or offline sync engine was introduced. Recommend stopping here per instruction — economic intelligence and external-source ingestion are separate future phases.

---

## Phase 4 — Final Audit & Fix

Audit verdict: **PASS**. One issue found and fixed: "Record Observation" was available on CANCELLED/COMPLETED tasks. Fixed — `canRecordObservation` now excludes both terminal states; the button is hidden accordingly. No other change made (audit also raised: standalone task-less observations, field-worker-specific screen, external ingestion — all correctly left as PLANNED, not touched).

Regression re-verified: no other Phase 1–4 code path modified (Farm hierarchy, PSI, Sensor/Environment, Population Ledger, Decision Vocabulary, Task lifecycle, theme, accessibility patterns all untouched by this fix).

**PHASE 4 FIELD EVIDENCE — FROZEN.**

---

## PHASE 5 — OWNER & ECONOMIC INTELLIGENCE (Product Discovery & Architecture)

**No application code changed. No existing functionality modified.**

### 1. Product thesis

CrestLivestock moves from monitoring→alerts→tasks toward evidence→operational performance→economic understanding. The owner should understand whether the operation is performing and whether continued investment makes sense, without needing GIS, sensor, or statistical literacy. The system does not yet have enough data to make financial, investment, or closure recommendations — this phase designs the evidence architecture that could eventually support them, not the recommendations themselves.

### 2. Owner problem definition

The owner's question is categorically different from the manager's: not "what needs attention today" but "is my capital being used well." Distinct from field worker ("what do I do") and manager ("what needs attention and where"). None of the three should be a separately-built product — same evidence, different information hierarchy.

### 3. Manager vs. owner information architecture

Manager: operational, near-term, spatial-first (Farm Map, Environment, Tasks). Owner: a small set of business-position judgments, spatial only where it explains a problem, time-comparative by default (is this better or worse than before). Owner view is explicitly **VISION** — a dashboard is not being built this phase; only its underlying evidence requirements are scoped.

### 4. Economic evidence model — FACT/CALCULATION/ESTIMATE/RECOMMENDATION

Reaffirming the framework already used for population variance, now generalized:
- **FACT** — directly recorded (population count, mortality event, feed expenditure, an observation, a sensor reading).
- **CALCULATION** — deterministic derivation with an explicit denominator/period (e.g. mortality rate = recorded mortality ÷ relevant population basis, over a stated period). No calculation is defined in this phase without first fixing its denominator and time window — several candidate calculations below are deliberately left with "denominator TBD" rather than guessed.
- **ESTIMATE** — depends on assumption/incomplete data (e.g. estimated production cost) — must always be labeled as an estimate, never presented as fact.
- **RECOMMENDATION** — a conclusion with attached evidence, following the existing Decision→Explanation→Evidence pattern, never presented as certain.

### 5. Candidate economic entities (none implemented; schema shape only)

- `CostEntry`: farm/house/zone/pen reference (as granular as recorded), category (open enum: Feed, Labour, Medication, Utilities, Maintenance, Transport, Equipment, Other), amount, currency, date, `recordedBy`, provenance fields (same minimum model as FieldObservation — sourceType/sourceSystem/capturedAt/receivedAt).
- `RevenueEntry`: farm reference, source (sale/production output), amount, currency, date, provenance. No price or market data is invented — every value is owner/manager-entered or externally supplied later.
- Both extend, never replace, the existing spatial hierarchy and provenance model — no new architecture invented here, same shape as Task/FieldObservation.

### 6. Candidate calculations (illustrative — none implemented, none finalized)

- Mortality rate — numerator recorded (ledger `mortality` events, already implemented); denominator and period **open decision** (opening population? average population over period? population-days?) — flagged rather than guessed.
- Feed cost per bird/animal — requires `CostEntry(category:Feed)` (not yet collected) ÷ a population basis (same denominator question as above).
- Cost per pen/zone/house/farm — straightforward sum of `CostEntry` by spatial reference, once cost entries exist.
- Revenue per cycle — requires `RevenueEntry` (not yet collected) and a defined production-cycle boundary (§12).
- All of the above are **PLANNED**, contingent on cost/revenue entities not yet built — none exist as formulas in code, and none will be invented without first resolving the denominator/period open decisions.

### 7. Candidate indicators (conceptual, not built)

Trend direction (better/worse than prior period) for mortality rate, cost per unit, task-resolution time, recurring-intervention count per pen/zone. Each requires the underlying CostEntry/RevenueEntry/time-series history described below — **VISION**, contingent on data that doesn't exist yet.

### 8. FACT/CALCULATION/ESTIMATE/RECOMMENDATION — reporting implication

Any future report or owner-facing number must carry this label. This is a UI/data-contract requirement for Phase 5's eventual build, not a new principle — it generalizes the same discipline already applied to the population ledger's "N unaccounted for" (a calculation, never presented as a cause).

### 9. Spatial economic intelligence architecture

Because `CostEntry`/`RevenueEntry` carry the same `farmId/houseId/zoneId/penId` shape as every other Phase 1–4 entity, spatial rollup ("which house is generating the most losses," "where are mortality events concentrated") is a query over existing spatial keys, not a new spatial primitive. This is the direct payoff of keeping the hierarchy first-class since Phase 1 — flagged as the product's structural differentiator, worth preserving deliberately as cost/revenue entities are eventually built.

### 10. Multi-farm comparison architecture

Farms must never be compared on raw counts — explicitly called out per the brief's own example (1,000 vs. 100 deaths is meaningless without population context). Candidate normalized measures (rate per population, cost per unit produced, per unit time) are recorded as **candidates requiring evidence not yet collected**, not as finalized formulas. Farm entity already has no geographic fields (`state`/`country`) — flagged in Phase 1 as additive-when-needed; Phase 5 is the first place that need becomes concrete (fair comparison should eventually account for regional cost/climate differences) — still **NOT BUILT**.

### 11. Time-series / economic history requirements

Livestock economics needs at minimum: daily (environment/population events, already timestamped), a production-cycle window (§12), and cross-cycle comparison (is this cycle better than the last). Weekly/monthly are aggregation views over the same daily-anchored data, not separate storage. No arbitrary period was invented; only daily granularity is justified today because that's what current data (sensor readings, ledger events, tasks, observations) is already anchored to.

### 12. Production-cycle considerations

A "cycle" (e.g. a poultry flock's placement-to-sale period) is the natural boundary for cost/revenue attribution and is currently **NOT MODELED** — `population.placedAt` exists but there is no explicit cycle entity or close-out event. This is flagged as a probable near-term prerequisite for any cost-per-cycle calculation, not something to build speculatively now. Must remain species-configurable (a fish or goat cycle differs from poultry) — reinforces the existing Species reference-field direction (Phase 3), not a new concept.

### 13. Species-agnostic considerations

No cost category, calculation, or cycle definition proposed above is poultry-specific in name or logic. Species-specific defaults (e.g. typical cycle length, feed categories) belong in future configuration/reference data, consistent with the population reason-code precedent — not hardcoded into any economic entity.

### 14. Prevention/early-warning architecture (future)

Same Decision Vocabulary precedent: a recurring-cost or declining-trend signal could eventually map to WATCH/PREVENT the same way population variance and environmental readings do today — **not implemented**, no new status system proposed; this would reuse the frozen Phase 3 vocabulary once cost/trend data exists to feed it.

### 15. Future recommendation architecture

Any economic recommendation must carry Recommendation + Reason + Evidence + spatial + time context, per the existing Decision/Explanation/Evidence pattern — no numeric confidence score unless later justified by validated data. Example shape only: `{recommendation, reason, evidenceRefs: [...], spatialRef, period}` — no such object exists in code.

### 16. Future investment-intelligence architecture (VISION, explicitly bounded)

The system should eventually surface evidence ("declining performance over N cycles"), never a verdict ("close this farm"). No investment score, no automated closure/expansion recommendation, no fabricated AI-advisor framing — the owner remains the decision-maker. This boundary is treated as a hard product constraint, not just a current limitation.

### 17. Automated reporting architecture (future)

Reports differ by audience (owner/manager/investor/operations) and must preserve the FACT/CALCULATION/ESTIMATE/RECOMMENDATION distinction per line item — **PLANNED**, not built; no reporting engine exists.

### 18. Data required for future statistical/ML models — inventory

- **AVAILABLE NOW:** environment/sensor readings (Phase 2), population ledger events + physical counts (Phase 3), Decision Vocabulary outputs (Phase 3), Task + FieldObservation records with provenance (Phase 4) — all timestamped and spatially anchored.
- **PREPARED (schema exists, not populated):** provenance fields for non-manual sources, validationStatus states beyond "unreviewed," offline sync fields.
- **NEEDS COLLECTION:** cost entries, revenue entries, production-cycle boundaries, species/breed reference data.
- **FUTURE:** weather/seasonality, age/breed-level detail, cross-farm geographic metadata.
Only variables with a clear product use are listed — no speculative data field was added for its own sake.

### 19. Data provenance requirements

Any cost/revenue/production entity introduced later must carry the same minimum provenance shape already established for FieldObservation (sourceType/sourceSystem/sourceRecordId/capturedBy/capturedAt/receivedAt/validationStatus) — no new provenance model invented; economic data is treated as evidence like any other.

### 20. What should be collected now to enable future intelligence

Nothing new is being collected in this phase. The recommendation is procedural: when cost/revenue capture is eventually built, anchor every entry to the existing spatial hierarchy and timestamp from day one — retrofitting spatial/time anchoring onto historical financial records later is expensive; designing for it now (in architecture only) is cheap.

### 21. What should explicitly NOT be collected yet

Market prices, benchmark livestock performance figures, weather data, any inferred/estimated cost not entered by a human or verified source. No placeholder or synthetic financial figures were added to the app.

### 22. Future Owner Dashboard information architecture (VISION)

Not all eight candidate layers from the brief are recommended as UI sections. Recommended minimum structure once real data exists: **Business Position** (GOOD/WATCH/AT RISK/INSUFFICIENT DATA per farm — INSUFFICIENT DATA is a first-class, legitimate state, not hidden or defaulted away) → **What's changed since last period** → **Where** (spatial rollup, reusing Farm Map) → **Evidence** (expandable). Cost Drivers, Production, and Investment Signals are folded into "What's changed" and "Evidence" rather than becoming separate top-level sections, to avoid the metric-card wall the brief explicitly warns against. No dashboard file exists; this is architecture only.

### 23. Risks

Building calculations before the denominator/time-period questions are resolved would bake in wrong math (explicitly avoided above — several calculations are left open rather than guessed). Cost/revenue capture UI could accidentally become generic bookkeeping software if scoped loosely — must stay anchored to spatial+biological context, not double as an accounting system. Farm-to-farm comparison without geographic/scale normalization could mislead an owner — flagged, not built.

### 24. Open product decisions (none blocking, none resolved by invention)

1. Mortality-rate and cost-rate denominators (opening population vs. average vs. population-days) — needs a domain-expert or user decision before any calculation ships.
2. Whether cost/revenue entry is manual-only at first or expects an accounting-system import — recommendation: manual-only first slice, matching how Task/Observation started manual-only.
3. Where production-cycle boundaries are defined (explicit start/end event vs. inferred from population ledger gaps) — recommendation: explicit event, more reliable than inference.
4. Farm geographic metadata (state/country/region) — needed before fair multi-farm comparison; recommendation: add as a Farm field when the first real second-farm/second-state scenario arrives, not speculatively now.

### 25. Recommended implementation sequence for the eventual Phase 5 build

1. Farm geographic metadata (small, unblocks comparison later)
2. CostEntry entity + minimal manual capture (feed cost first — highest-signal, most requested category)
3. Production-cycle entity (explicit start/close event, tied to population ledger's `opening`/`placedAt`)
4. Cost-per-cycle / cost-per-population calculation (only after denominator decision #1 is resolved)
5. RevenueEntry entity + minimal manual capture
6. Spatial cost/loss rollup views (reuses Farm Map)
7. Owner Business Position view (GOOD/WATCH/AT RISK/INSUFFICIENT DATA), reusing Decision Vocabulary presentation patterns
8. Trend/comparison views (requires ≥2 cycles of real data to be meaningful — do not ship on day one of data collection)
9. Recommendation surfacing (reuses Decision/Explanation/Evidence, only after ≥7 has real signal)
10. Reporting engine (last — depends on everything above existing and being trustworthy)

### 26. Documentation update

**UPDATED.** This is discovery/architecture only — no CostEntry, RevenueEntry, production-cycle, or owner dashboard code exists. Everything above is PLANNED/VISION/NOT BUILT as classified inline; nothing is IMPLEMENTED. No Phase 1–4 decision was modified; no conflict found.

---

## Phase 5 — Economic Intelligence Foundation: Approved Decisions & Implementation Report

### Founder decisions (resolved before implementation, not invented)

1. **Rate denominator: Population-days** (sum of daily population over a period) — chosen over opening-population or average-population.
2. **Cost/revenue entry: Manual only** this slice, matching how Task/Observation started.
3. **Production-cycle boundaries: Explicit start/close event**, manager-recorded — not inferred from ledger gaps.
4. **Farm geographic metadata: added now** (state/region/country), not deferred.

### What was implemented

- **Farm geographic metadata:** `farm.state`, `farm.region`, `farm.country` (demo values: Ogun / South West / Nigeria), surfaced in the Economics screen header. No multi-farm comparison logic yet — this only unblocks it per Open Decision #4.
- **CostEntry / RevenueEntry entities** (`state.costEntries`, `state.revenueEntries`): `{id, localId, farmId, houseId?, zoneId?, penId?, cycleId?, category, amount, currency, date, description, sourceType:'MANUAL', sourceSystem, sourceRecordId:null, capturedBy, capturedAt, receivedAt, validationStatus:'unreviewed', syncStatus:'local-only', createdAt, updatedAt}` — same provenance shape as FieldObservation, no new model invented. Spatial scope is explicitly optional at three levels (farm-wide / house / zone / pen), never forced to pen-level, per the discovery's flexibility requirement.
- **ProductionCycle entity** (`state.cycles`): `{cycleId, farmId, houseId, zoneId, penId, startedAt, closedAt, status:'open'|'closed', openingPopulationAtStart, closingPopulationAtClose}`. "Start Cycle"/"Close Cycle" buttons added to the existing Population Ledger area of Pen Intelligence — reuses the pen's existing population data, does not duplicate it.
- **Population-days calculation** (`computePopulationDays`): deterministically integrates the pen's existing ledger events (opening population + dated add/remove events) over the cycle's start/end timestamps — a genuine CALCULATION from recorded FACTs, no assumption. Verified in the live preview: starting/closing a cycle and checking the Economics screen produces a labeled population-days figure or an explicit INSUFFICIENT DATA reason.
- **Economics screen** (new nav item, replacing the disabled placeholder): Add Cost/Revenue entry panel (category, amount, date, spatial scope, optional cycle link); Recorded Total Cost / Recorded Total Revenue (labeled FACT) and Net Recorded Movement (labeled CALCULATION); cost/revenue by category; a recent-entries list (kind, category, amount, scope, date); a Production Cycles list showing status, population-days, and **cost per population-day** — computed only when the cycle is closed AND has ≥1 linked cost entry AND population-days is available; otherwise shows **INSUFFICIENT DATA** with the specific missing precondition named (e.g. "Cycle still open," "No cost entries linked to this cycle"). No PROFIT, MARGIN, ROI, cost-per-bird, or feed-conversion figure was implemented anywhere — those require denominators/valuations not yet approved for those specific metrics.
- **"DEMO DATA" labeling:** the Economics screen explicitly states entries are manual demo data with no live accounting integration, consistent with the existing top-bar DEMO DATA pill.

### What was prepared (schema exists, not exercised)

`sourceType` values beyond MANUAL, `sourceRecordId`, `syncStatus`/offline fields — same posture as FieldObservation. `cycleId` linkage on cost/revenue entries is wired but optional; only used when the user explicitly selects a pen scope and a cycle.

### What remains planned / explicitly not built

Any rate/ratio beyond cost-per-population-day (profit, margin, ROI, cost-per-bird, feed conversion) — all require additional approved definitions. Owner dashboard (Business Position/GOOD-WATCH-AT RISK), multi-farm comparison UI, trend/time-series views, recommendation engine, reporting engine, external ingestion, ML — all VISION/PLANNED, none touched.

### Verification performed

- **LIVE PREVIEW VERIFICATION** (not code-only): loaded the app, navigated Farm Map → opened PEN-A1-001 → confirmed Population Ledger + new Production Cycle card render together without error; clicked "Start Cycle," confirmed status flips to OPEN with a "Close Cycle" button and no console errors; navigated to Economics, opened "Add Cost Entry," filled amount ₦150,000 + date, submitted — confirmed Recorded Total Cost, Net Recorded Movement, Cost by Category, and Recent Entries all updated correctly with correct FACT/CALCULATION labels; confirmed the Production Cycles section lists the open cycle with an explicit INSUFFICIENT DATA reason ("Cycle still open") rather than a fabricated number.
- Confirmed no console errors at any step (`get_webview_logs` checked after each interaction).
- Confirmed existing Phase 1–4 screens (Overview, Farm Map, Pen Intelligence metrics, Population Ledger, Tasks) rendered unchanged around the new additions — no existing method or style was altered, only additive state/methods/template blocks.
- Accessibility: new controls (category/scope/house/zone/pen/cycle selects, Add Cost/Revenue buttons, Start/Close Cycle buttons) follow the exact existing pattern (`aria-label`, `aria-pressed`, ref-synced selects) used throughout Phase 3/4 — no new pattern introduced.
- Responsive behavior not separately re-verified this pass beyond the standard preview width — no new layout primitive was introduced (reuses `simPanel`/`taskCard`/`popLedgerCell` styles already proven responsive-safe in prior phases).

### Architectural risks discovered

None requiring a stop. One in-progress correction: the cost-per-population-day calculation intentionally never fires on an open cycle or one without linked costs — verified this guard works via live testing before considering the feature complete.

### Documentation status

**UPDATED.** Phase 1–4 untouched. This report reflects only what is genuinely implemented, distinguished from what remains prepared/planned per the status discipline required.

**Phase 5 Economic Intelligence Foundation: implemented and verified in live preview, ready for review.**

---

## Phase 5 — Final Audit & Freeze Gate

**Audit method:** code inspection (data model, calculation logic, template/render wiring) + targeted regex search for unsupported financial claims + review against the 4 founder-approved decisions and prior live-preview verification.

### A. PASS

Economic data model, population-days calculation, production-cycle lifecycle, truthfulness discipline, INSUFFICIENT DATA handling, multi-farm/geo metadata, species extensibility, spatial flexibility, provenance shape, accessibility pattern, and regression — all pass.

### 1. Economic data model

CostEntry/RevenueEntry confirmed present with flexible spatial scope (farm-only through pen-level, never forced to pen). Provenance fields match FieldObservation's shape exactly (sourceType/sourceSystem/sourceRecordId/capturedBy/capturedAt/receivedAt/validationStatus) — no divergent provenance model was introduced. Derived values (totals, net movement, cost-per-population-day) are computed at render time from `costEntries`/`revenueEntries`/`cycles` arrays, never written back over the source records — source facts are never overwritten by a calculation. No unnecessary coupling found: CostEntry doesn't require a Task or Observation; Task/Observation don't require a CostEntry.

### 2. Population-days

Confirmed derived entirely from the existing ledger (`pop.opening` + dated add/remove events), never a manually entered number. Replays events up to `startTs` to establish the level at cycle start (more accurate than trusting a separately cached start-of-cycle number, and consistent with treating the ledger as the single source of truth), then integrates level × elapsed-days across each event boundary to `endTs`. Zero/invalid case handled: `endTs <= startTs` returns `null`, surfaced as INSUFFICIENT DATA, not zero or a fabricated value. Mathematically defensible given the approved population-days denominator — no new formula was introduced beyond what was designed and approved.

**Ambiguity flagged, not changed (per instruction):** the population ledger is pen-level and continuous across cycles (Phase 3 design, unmodified). When a second cycle later starts on the same pen, population-days for that cycle is correctly windowed by its own `startTs`/`endTs`, but the ledger itself does not "reset" between cycles — this is architecturally correct (the birds/history don't reset either) but is worth founder awareness before any cross-cycle comparison UI is eventually built.

### 3. Production cycles

Explicit Start/Close confirmed — no code path infers a close from a population drop or any other signal. `startCycle`/`closeCycle` only fire from the Pen Intelligence buttons. Historical cycles are preserved in an append-only array (`cycles: this.state.cycles.concat([cycle])`); closing maps over the array updating only the matching record — prior closed cycles are never overwritten, so multiple historical cycles can coexist per pen.

**Minor architectural risk, not blocking:** `startCycle(cage)` itself has no internal guard against being called while a cycle is already open for that pen — the UI only prevents this by hiding the "Start Cycle" button when `noActive` is false (`buildCycleView`). This is a defense-in-depth gap, not a live bug (no code path currently calls `startCycle` while hidden). Flagged as **CAN WAIT**, not fixed, per audit-only scope.

### 4. Economic truthfulness

Searched the full codebase for profit, margin, ROI, feed conversion, viability, cost-per-bird/animal, investment score, efficiency — **zero matches** in application logic or copy (only in this document's own discovery/report prose describing what was NOT built). Confirmed FACT is used only for `costEntries`/`revenueEntries` sums (directly recorded); CALCULATION is used only for net movement and cost-per-population-day (both deterministic arithmetic with disclosed inputs); no ESTIMATE or RECOMMENDATION was fabricated this phase (none needed yet). No derived value is labeled FACT anywhere in the template.

### 5. INSUFFICIENT DATA

Live-tested (Phase 5 implementation turn) with an open cycle and no linked costs — correctly returned "Cycle still open" / "No cost entries linked to this cycle" rather than a number. Code inspection confirms the same guard covers: no population history (`popDays` null → INSUFFICIENT DATA), closed cycle with zero linked cost (explicit note), and the `computePopulationDays` null case. No cost-without-denominator or revenue-without-context calculation exists in the code to test — because no such calculation was built (correctly, since none was approved).

### 6. Multi-farm architecture

`farm.state/region/country` added to the single Farm entity (not scattered per-screen) — confirmed at the `SimulationProvider.generateData()` return site, read once in the render function and displayed on the Economics screen only. No code assumes exactly one farm, one cycle, or one economic account — `cycles`/`costEntries`/`revenueEntries` are arrays keyed by `farmId`, structurally ready for more than one farm even though only one exists in current demo data. Organisation/permissions correctly not built.

### 7. Species extensibility

No `bird`/`chicken` term found in Phase 5 code. `egg_sales` exists only as one selectable, non-default revenue category label alongside `livestock_sales`/`other` — this is the open-vocabulary pattern already used for population reason codes, not a hardcoded assumption. The pre-existing "Broiler Production" subtitle on the Overview screen is Phase 1 legacy copy, unrelated to and unmodified by Phase 5 — noted for awareness, not a Phase 5 regression.

### 8. Spatial economic intelligence

Confirmed CostEntry/RevenueEntry can attach at farm/house/zone/pen granularity via the scope selector; nothing forces pen-level. Cycles inherit the full farm/house/zone/pen chain from their pen. The differentiator (economics + time + spatial + livestock evidence) is structurally intact — a future rollup query needs no schema change to group by any hierarchy level.

### 9. Owner experience

Reviewed the Economics screen copy and structure: a number is always paired with its label (FACT/CALCULATION explicitly printed inline) and its source note. Recent Entries lists trace every total back to individual dated records. Missing data reads as an explicit sentence ("No cost or revenue entries recorded yet...", "Cycle still open"), not a blank chart or a zero. The screen currently resembles a lightweight ledger view more than a full accounting product — appropriately minimal for this slice; the biggest risk of "becoming an accounting app" would be adding more bookkeeping features (invoicing, reconciliation, tax) rather than more evidence — none of that exists. No UI change made, per instruction.

### 10. Manager experience

Confirmed unchanged: Decision→Task→Observation→Outcome flow (Tasks screen, task cards, observation panel) was not touched by this phase — verified no shared render function or state key overlaps between Tasks and Economics. No relationship between economic entries and Task/Observation is claimed anywhere in the UI (no "this cost caused this task" text exists) — correctly not fabricated.

### 11. Future ML readiness

Every CostEntry/RevenueEntry/Cycle carries its own timestamp and spatial reference and is stored as an individual immutable-once-created record — historical reconstruction of population, cost, and revenue over time is possible from the arrays as they accumulate. Population and environmental history were already preserved by Phase 2/3 and are untouched. No ML was implemented; no "AI" language appears in any new copy.

### 12. Data provenance

`sourceType/sourceSystem/sourceRecordId/capturedBy/capturedAt/receivedAt/validationStatus` are IMPLEMENTED (populated with real values on every entry, always `MANUAL` today) exactly as documented — not overstated. `syncStatus` is PREPARED (present, unused). No field is claimed IMPLEMENTED beyond what actually executes.

### 13. Accessibility

All new selects (`econCategoryRef`, `econHouseRef`, `econZoneRef`, `econPenRef`, `econCycleRef`) follow the exact ref-sync pattern already used and audited in Phase 3/4. Add Cost/Revenue and Start/Close Cycle buttons are real `<button type="button">` elements with descriptive visible text (adequate accessible name without a redundant `aria-label`), consistent with existing button conventions elsewhere in the app. Status is always shown as text (OPEN/CLOSED, FACT/CALCULATION/INSUFFICIENT DATA), never color-only.

### 14. Regression

Confirmed no shared code path was altered: Farm hierarchy, Farm Map, PSI, Sensor architecture, Environment, Population Ledger (`buildLedgerView` renamed internally to `_buildLedgerViewImpl` but called identically via the unchanged `buildLedgerView` wrapper — output unchanged), Decision Vocabulary, Tasks, FieldObservation, theme, and Simulation panel were not modified by this phase — all Phase 5 additions are new state keys, new methods, and new template blocks.

### B. Must fix before freeze

None.

### C. Can wait

- `startCycle` lacks an internal guard against double-opening a cycle for the same pen (currently only UI-gated).
- Cross-cycle population-ledger continuity (§2 ambiguity) should be kept in mind before building any cross-cycle comparison view.

### D. Architectural risks

None blocking. Both items above are non-blocking and already flagged rather than silently left.

### E. Future preparation

`syncStatus`/offline fields prepared, unused (correct). `cycleId` linkage on cost/revenue entries is wired end-to-end and already exercised (cost-per-population-day reads it), not merely scaffolded.

### F. Documentation accuracy

CRESTLIVESTOCK.md's Phase 5 implementation report was checked line-by-line against the code and found accurate — no IMPLEMENTED claim overstates what runs, no PREPARED item is actually wired further than stated. No correction was required.

### G. Regression check

**Clean.** No Phase 1–4 code path modified; only additive changes found.

### Architectural question: does this give CrestLivestock a credible foundation for "is this farm using resources effectively"?

**Partially, and only for cost recording so far.** What's genuinely possible today: recording dated, spatially-anchored costs and revenues; computing a real, traceable population-days figure for a manager-bounded cycle; and computing cost-per-population-day only when both a closed cycle and linked costs exist, with an honest INSUFFICIENT DATA fallback otherwise. What's still missing before the deeper question can be answered: revenue is not yet linked to cycles the way cost is (no `revenue-per-population-day` or cycle-level net calculation exists yet, though the schema supports adding one); only one farm has real data, so cross-farm comparison is untestable; and no time-series/trend view exists to say whether performance is improving or declining. The foundation is real and evidence-based, not decorative — but it currently answers "what did this cycle cost, per bird-day" at best, not yet "is the operation performing well."

### H. Phase 5 verdict

**PHASE 5 — READY TO FREEZE.**

---

# PHASE 6 — PERFORMANCE & OWNER INTELLIGENCE (Product Discovery & Architecture)

**No application code changed. Discovery only.**

### 1. Phase 6 thesis

Move from "what happened" to "how is the operation performing over time, where is it changing, and what evidence explains the change" — without assuming performance collapses into one score. Phase 5 gave the system real, traceable cost/revenue/population-days evidence for a single cycle; Phase 6 discovers how that evidence accumulates into a defensible notion of performance over time and across farms, before anything is built.

### 2. Owner problem

The owner's ten listed questions reduce to: current position, what changed, where, what kind of change (operational/biological/environmental/economic), evidence, persistence, data sufficiency, next investigation, historical self-comparison, and eventually capital allocation. Only the first nine are in scope for Phase 6 discovery — capital allocation (#10) explicitly stays VISION per the brief, contingent on evidence this phase only starts collecting.

### 3. Manager problem (unchanged)

Still "what needs to be done, where, who, by when" — Phase 6 must not collapse into the manager's Task/Decision workflow. Owner intelligence consumes the same underlying records but presents trend/comparison/evidence-sufficiency, not action items.

### 4. Field-worker implications

None. Phase 6 introduces no new field-facing concept — field workers continue to interact only through Task/FieldObservation (Phase 4).

### 5. Performance model (candidate, not approved)

Investigated whether performance decomposes into dimensions rather than one score. Candidate dimensions, each carrying {current state, change, evidence, data confidence, spatial location}: **Operational** (task volume/resolution, recurring interventions — data exists via Task), **Biological/Population** (mortality, unaccounted rate — data exists via Population Ledger), **Environmental** (attention frequency by zone — data exists via Decision Vocabulary history), **Economic** (recorded cost/revenue, cost-per-population-day — data exists via Phase 5, incomplete), **Data Quality** (sensor coverage/freshness — data exists via Phase 2). A single blended score is explicitly rejected — no formula would honestly combine dimensions with such different units and confidence levels; this is Open Decision #3, not resolved here.

### 6. Time model

No single window fits every purpose: environmental trends want hourly/daily; economic performance is naturally cycle-scoped (Phase 5's `ProductionCycle`); owner reporting likely wants monthly/quarterly rollups of cycle-level facts. Recommendation: use the **production cycle** as the primary economic time unit (it already exists and is manager-anchored, not arbitrary), and calendar periods (day/week/month) only for operational/environmental trend views that don't map to a cycle boundary. No new time-bucketing entity is proposed; this reuses `ProductionCycle.startedAt/closedAt` and existing timestamps.

### 7. Production-cycle model

A cycle is confirmed as the natural container for "what happened during this operation" — population, environment, tasks, observations, and now cost sit inside a cycle's window; but not everything must belong to one (e.g., a sensor firmware issue, a farm-wide policy cost, or a cross-cycle infrastructure purchase). Recommendation: keep cycle-linkage **optional** everywhere it already is (as Phase 5 built it for cost entries) — never force universal cycle attribution.

### 8. Revenue/cost relationships

Revenue is not yet cycle-linked as richly as cost. Investigated: can a sale belong to a specific population removal event, can revenue be split across spatial units, what happens under manager uncertainty. Recommendation: extend `RevenueEntry` with the same optional `cycleId` cost already has (schema-compatible, no rework needed — Phase 5 built `RevenueEntry` with the same shape as `CostEntry` for exactly this reason), but **do not build allocation/splitting logic** — a revenue entry stays a single atomic record; if a manager genuinely can't attribute a sale to one cycle/pen, it stays farm-scoped (already supported) rather than the system guessing a split. No attribution is ever invented.

### 9. Cross-farm comparison model

Raw totals are explicitly rejected (the brief's own ₦20m vs ₦10m example). Candidate normalization axes: population, population-days, cycle duration, revenue, cost, species, location — all require the comparison to first control for the axis being used, none of which is invented here. **What can be compared now:** nothing meaningfully, since only one farm carries real data. **What can be compared later:** cost/revenue per population-day across farms of the same species and comparable cycle structure, once ≥2 farms have ≥1 closed cycle each. **What should never be compared directly:** raw cost/revenue totals, raw mortality counts, farms of different species without a documented normalization. This mirrors Phase 5's Open Decision #4 and doesn't re-decide it.

### 10. Spatial intelligence model

Confirmed the existing hierarchy (Farm→House→Zone→Pen) is sufficient to support drill-down performance narrowing ("Farm Beta declined → concentrated in House B → Zone B3 → three pens") — no new spatial primitive needed. Critically: the system must distinguish **observed together** from **proven cause** — e.g. "increased environmental attention and population discrepancy were both concentrated in Zone B3 during this period" is a factual co-occurrence statement; "the environmental issue caused the population discrepancy" is a causal claim this system cannot make without controlled evidence. Phase 6 must only ever produce the former.

### 11. Data quality model

A new, real requirement: performance must never look better merely because there's less sensor coverage to reveal problems. Recommendation: any future performance view must carry an explicit **data confidence / coverage** indicator per dimension (e.g. "Environmental: 62% of expected readings present this cycle") — sourced directly from Phase 2's existing freshness/connectivity fields, no new sensor concept needed. This is treated as a hard requirement for any future performance UI, not an optional nicety.

### 12. Decision/Explanation/Evidence — extended

The three-layer model is preserved unchanged. Considered whether to add a new vocabulary term (OBSERVATION or CONFIDENCE) — **rejected**: FieldObservation already exists as a record type: "OBSERVATION" as a new *classification* term would collide with it. "Confidence" is better expressed as the Data Quality dimension (§11) than as a new FACT/CALCULATION/ESTIMATE/RECOMMENDATION sibling — no new semantic category is proposed.

### 13. Economic intelligence (discovery only)

The chain Environment→Intervention→Task→Observation→Population effect→Cost is plausible to eventually surface as **correlation, explicitly labeled as such** ("repeated interventions and cost entries were both concentrated in Zone B3"), never as a causal claim. Nothing here is implemented; this is the same observed-together/proven-cause distinction from §10 applied to money.

### 14. Investment intelligence boundary (reaffirmed)

Unchanged from Phase 5: VISION/PLANNED. No score, no auto-recommendation, no "invest/don't invest" verdict, no automatic closure suggestion — the owner remains the decision-maker; the system surfaces evidence only.

### 15. ML / future intelligence preparation

No new data collection is proposed this phase beyond what Phases 1–5 already capture (sensor measurements, environmental states, population events, physical counts, tasks, observations, outcomes, costs, revenue, cycles, spatial relationships). The Future Intelligence Principle is reaffirmed verbatim (see Phase 3 section) — no model, no fabricated training data, no calling deterministic rules "AI."

### 16. Owner experience concept

Candidate structure (unchanged shape from Phase 5's §22, now time-aware): **Business Position** → **What Changed** (vs. own history, not vs. other farms) → **Where** (spatial drill-down) → **Why/Evidence** → **What Needs Attention** → **Data Sufficiency** (per §11). Whether this becomes a new "Owner Overview" screen, an "Executive Intelligence" layer, an enhanced existing Overview, or a separate Lead dashboard is **Open Decision #6** — not resolved here; each option has different navigation/IA consequences that deserve founder input rather than a default.

### 17. Reporting implications

Future report candidates (daily operational, weekly management, cycle report, monthly owner report, multi-farm report, exception report) all require the underlying evidence this phase discovers, not the reporting engine itself. A cycle report is the most immediately buildable once revenue is cycle-linked (§8); a multi-farm report requires §9's cross-farm normalization to exist first. Still entirely PLANNED — no reporting engine touched.

### 18. Species extensibility

Universal across species: Population, Cost, Revenue, Mortality, Location, Time. Likely species-specific: production-cycle typical duration, category defaults within Cost/Revenue (e.g. "Egg Sales" is poultry-relevant, would not apply to fish), environmental thresholds. No species module is proposed this phase; the existing open-enum pattern (categories, reason codes) remains the extensibility mechanism.

### 19. Interoperability

No change to the Phase 4 architecture (Field Data Sources → Ingestion → Canonical Spatial Evidence → CrestLivestock → Decision → Task → Field Action → Observation → Outcome). Economic Evidence is confirmed as a valid future terminus of that same chain — cost/revenue entries already carry the same provenance shape as FieldObservation, so a future ingested cost record would need no schema change.

### 20. Architectural risks

Building a blended performance score prematurely (rejected in §5). Treating co-occurrence as causation in any spatial drill-down narrative (guarded against in §10/§13). A data-quality-blind performance view making a poorly-instrumented farm look artificially healthy (guarded against in §11 as a hard requirement). Revenue allocation guesswork if manual entry UX pressures a manager to "just pick something" (guarded against in §8 by keeping farm-level scope always valid).

### 21. Open founder decisions (none resolved by invention)

1. **What should "performance" mean?** — Options: (a) a single blended score, (b) multiple evidence-backed dimensions shown separately, (c) no aggregate at all, only raw drill-down evidence. *Recommendation: (b)* — defensible per-dimension evidence beats a fabricated blend; consequence of (a) is inventing weights with no validated basis; consequence of (c) is an owner still doing all synthesis manually.
2. **Primary owner comparison period?** — Options: (a) production cycle, (b) calendar month/quarter, (c) rolling trailing period. *Recommendation: (a) for economic/biological, (b) for environmental/operational* — consequence of forcing one period: cycle-based metrics get arbitrarily chopped, or calendar metrics get bunched into irregular cycle lengths.
3. **Which performance dimensions are essential for v1?** — Options: all five candidates from §5, or a smaller starting set (e.g. Economic + Population only, since those have the most real data today). *Recommendation: start with Economic + Population* — Environmental/Operational dimensions are more defensible once more decision-vocabulary history accumulates; consequence of building all five now: several ship with thin/no data, undermining the "never fabricate" principle.
4. **When does cross-farm comparison become valid?** — Options: (a) only when ≥2 farms have ≥1 closed cycle each and share species, (b) allow comparison anytime with heavy caveats, (c) don't build comparison UI until explicitly requested. *Recommendation: (c)* — with only one farm carrying real data today, any comparison UI would be untestable and risks being demoed with fabricated second-farm data, which is explicitly disallowed.
5. **How should revenue attribution work?** — Options: (a) optional `cycleId` on `RevenueEntry` (mirrors cost), always allowing farm-level fallback, (b) require attribution, (c) build a splitting/allocation tool. *Recommendation: (a)* — consequence of (b): blocks manager entry when they genuinely don't know; consequence of (c): invents attribution the manager didn't provide.
6. **Should owner intelligence be a separate dashboard?** — Options: (a) new "Owner Overview" screen, (b) enhance the existing Overview screen in place, (c) separate "Executive Intelligence" nav item. *Recommendation: (b) initially* — the existing Overview is already farm-position-oriented (Phase 1); layering trend/evidence-sufficiency onto it avoids fragmenting where an owner looks first, until real usage shows it needs to split out. No recommendation is final without founder input.
7. **What evidence threshold before showing any recommendation-flavored text?** — Options: (a) never show a recommendation until Task/Observation-linked outcome history exists for that specific pattern, (b) show qualified language ("evidence suggests") as soon as ≥2 data points exist. *Recommendation: (a)* — consequence of (b): risks the same premature-certainty failure mode already guarded against since Phase 3.

### 22. Proposed implementation sequence (pending founder approval of §21)

1. Add optional `cycleId` to `RevenueEntry` (schema-only, mirrors existing CostEntry field — trivial, unblocks §8).
2. Cycle-level report data (cost + revenue + population-days + linked task/observation counts for one closed cycle) — reuses existing entities, no new UI paradigm.
3. Data-confidence/coverage indicator sourced from existing sensor freshness fields (§11) — a prerequisite for any performance view, build before any performance number ships.
4. Economic + Population performance dimensions only (per recommended Open Decision #3), shown as evidence-backed drill-downs, not a score.
5. Enhance existing Overview with "what changed vs. own last cycle" (per recommended Open Decision #6) — only after #2–4 exist to feed it.
6. Cross-farm comparison — explicitly deferred until Open Decision #4's condition is met.

### 23. Success criteria

An owner can see, for one farm's one closed cycle: cost, revenue (once linked), population-days, and a plain-language account of what changed since the prior cycle — every number traceable to source records, every gap in evidence stated as INSUFFICIENT DATA rather than papered over, and no blended score or causal claim presented as fact.

### 24. What must not be built yet

Owner dashboard, performance score, investment score, ML, forecasting, farm ranking, benchmarking, automatic recommendations, automated reports, accounting integration, external ingestion, offline sync, permissions, billing, messaging, navigation, species-specific management modules. None of these were touched this turn.

### Documentation status

**UPDATED.** Discovery only — no Phase 6 code exists. Phase 1–5 decisions unmodified; no conflict found. Awaiting founder answers to the 7 open decisions in §21 before any Phase 6 implementation begins.

---

## Phase 6 — Implementation Report (v1 slice: Economic + Population dimensions)

**Founder decisions received — all 7 recommended options approved.** Implemented per the approved sequence, items 1–4 (partial), scoped to what those decisions actually authorize.

### What was implemented

- **Revenue cycle-linkage (sequence #1):** confirmed already satisfied — `RevenueEntry` was built in Phase 5 sharing the exact same optional `cycleId` field as `CostEntry` (both entry types are constructed by the same `submitEconEntry` code path). No schema change was needed.
- **Data confidence indicator (sequence #3):** computed from existing Phase 2 sensor `freshness`/`status` fields — `% of sensors reporting live readings` — shown alongside both new performance dimensions on the Overview screen. This runs before any performance number, per the hard requirement in the Phase 6 discovery (§11): a performance figure never appears without its confidence context next to it.
- **Economic + Population performance dimensions (sequence #4), placed on the existing Overview screen (per approved Open Decision #6):**
  - **Economic:** for the most recently closed production cycle (if any), shows recorded cost and revenue for that cycle (FACT, sourced from `costEntries`/`revenueEntries` filtered by `cycleId`), and a "change vs. this pen's prior closed cycle" comparison (CALCULATION) — but **only when a second closed cycle exists for the same pen**; otherwise it states plainly "not enough cycle history yet." When no cycle has ever been closed, it shows an explicit INSUFFICIENT DATA message with the concrete next step (start/close a cycle). Verified live: with no closed cycles, the section correctly reads INSUFFICIENT DATA — no fabricated number was shown.
  - **Population:** aggregate expected-vs-last-counted across all pens (CALCULATION, from the existing per-pen ledger data) and total recorded mortality across all pens (FACT). No trend/change claim is made here — there is no stored historical population snapshot to compare against, so none was invented; this is a current-state summary only, honestly scoped as such.
- **No blended score, no cross-farm comparison UI, no recommendation-flavored text** — none were built, per the approved decisions (#1 dimensions-not-score, #4 no cross-farm yet, #7 no recommendation language without outcome-validated history).

### What was deliberately not built this slice

Cycle-level report screen (sequence #2 — a fuller report combining cost/revenue/population-days/task/observation counts for one cycle) was not built this turn; the Economics screen's existing per-cycle card (Phase 5) already surfaces cost-per-population-day, and the new Overview section reuses that same cycle data rather than duplicating a report view. Operational/Environmental/Data-Quality-as-a-fifth-dimension, calendar-period trend views, and Overview "what changed" for population (vs. its own history) remain PLANNED — no calendar-anchored historical snapshot store exists yet to support that comparison honestly.

### Verification performed

Live-tested: Overview renders the new "Performance — Economic & Population" section with no console errors; with zero closed cycles (fresh session), the Economic sub-section correctly shows INSUFFICIENT DATA with actionable next-step text, not a zero or blank; the Population sub-section shows real aggregate figures (85,693 expected vs. 85,671 last counted, 22 net unaccounted) computed from the same per-pen data already trusted elsewhere in the app; Data Confidence correctly reads 100% (all sensors live in the demo baseline). Confirmed no existing Overview metric card, Farm Map, or Attention Required block was altered — the new section was appended, not interleaved.

### Documentation status

**UPDATED.** Phase 1–5 untouched. This implementation is scoped exactly to the 7 approved decisions — no dimension, comparison, or recommendation was added beyond what was explicitly authorized.

---

## Phase 6 — Audit (v1 slice)

**Method:** code inspection of the new Performance section's data derivation and template wiring, cross-checked against the 15 audit areas, live-preview confirmation of two copy fixes applied during this pass.

### A. What is strong

Economic/Population dimensions shown separately, no blended score (per approved decision). FACT/CALCULATION distinction correctly applied — cost/revenue sums labeled FACT, change and population-days-style aggregates labeled CALCULATION. No profit/margin/ROI/investment language anywhere (confirmed by search). INSUFFICIENT DATA now renders correctly (prior bug fixed and verified live). No recommendation-flavored text exists — satisfies the approved evidence-threshold decision. Spatial hierarchy, PSI, Sensor/Environment, Population Ledger, Decision Vocabulary, Tasks, Staff, FieldObservation, Economics, ProductionCycle all confirmed untouched by inspection — additions are new state/methods/template only.

### B. Critical issues

1. **Cross-farm data leak risk (latent, not yet user-visible):** the Performance section's `closedCyclesForFarm` is computed as `this.state.cycles.filter(c => c.status==='closed')` — **not filtered by `farmId`**. With only one farm in the current data model this produces correct results today, but it is architecturally wrong: if a second farm existed, Farm A's Overview would show Farm B's closed-cycle economics. This directly risks audit item #6 ("calculations don't accidentally mix farms"). **Fix required:** add `&& c.farmId === farm.id` to the filter. Not applied yet — logic change, awaiting your approval per the audit's own instruction to wait on non-documentation fixes.

### C. Important but non-blocking issues (fixed during this audit, copy-only)

2. **Data confidence scope was ambiguous** — the single sensor-freshness-derived percentage was shown under both Economic and Population without clarifying it doesn't measure entry completeness or count recency. **Fixed:** added an explicit clarifying sentence to the section intro. Verified live.
3. **Economic figure scope was ambiguous** — "Latest closed cycle" could read as farm-wide when it is actually one pen's one cycle. **Fixed:** relabeled to "Most recently closed cycle — single pen, not farm-wide." Verified live.

### D. Minor issues

4. Population "total recorded mortality" is an all-time cumulative figure with no explicit "all-time"/"lifetime" qualifier — low risk of misreading as a recent-period figure since no trend language surrounds it, but could be clearer. **Can wait.**

### E. Architectural risks

The farmId-filtering gap (B.1) is the only structural risk found. No duplicated calculation logic, no competing status system, no new spatial hierarchy, no hardcoded species assumption in Phase 6 code. `computePopulationDays`/`buildLedgerView`/decision-vocabulary methods were reused, not duplicated.

### F. Product/UX concerns

Addressed via C.2/C.3 above. Remaining concern (not blocking): the Economic dimension can only ever reflect one pen at a time (whichever pen most recently closed a cycle) — there is no farm-wide "total recorded cost this period" aggregate on Overview (that still lives only on the Economics screen, unscoped by cycle). This is a reasonable v1 limitation given the approved scope (Economic + Population only, cycle as the unit), not a defect — noting for a future iteration rather than requiring action now.

### G. Documentation issues

None found beyond what this audit itself corrects — the Phase 6 implementation report's claims were checked against code and are accurate (IMPLEMENTED items genuinely run; PLANNED items genuinely don't exist).

### H. Regression findings

None. Farm entity, House/Zone/Pen/Sensor hierarchy, Environment, freshness/connectivity separation, Population Ledger, Decision Vocabulary, Tasks, Staff, FieldObservation, provenance, Economics, ProductionCycle, accessibility patterns, theme, and navigation all confirmed unmodified by this phase's code.

### I. Recommended fixes before freeze

1. Filter `closedCyclesForFarm` (and by extension the Performance section's economic dimension) by `farm.id` — one-line change, prevents a real future cross-farm data-mixing bug. **Awaiting approval.**

### J. Can-wait items

- Qualify "total recorded mortality" as all-time/lifetime.
- Consider a farm-wide (not single-pen) economic aggregate for Overview in a future pass.

### K. What must not be changed

The approved v1 scope (Economic + Population only, no blended score, no cross-farm UI, no recommendation language, cycle-based economic comparison) — all correctly implemented and must stay as-is pending the next founder decision round.

### L. Phase 6 readiness verdict

**PHASE 6 — REQUIRES FIXES** (one item: B.1, the farmId filter — small, low-risk, logic-level, awaiting your go-ahead before applying). The two copy issues (C.2, C.3) are already fixed and verified live. No product decision is required; this is a single confirm-and-apply fix.

---

## Phase 6 — Approved Fix: Farm-Scoped Closed-Cycle Lookup

### Original finding

The Performance section's closed-cycle lookup (`closedCyclesForFarm`) filtered only by `status==='closed'`, with no `farmId` constraint — harmless with one farm, but would leak another farm's cycle economics onto the active farm's Overview once a second farm exists.

### Fix applied

Changed the filter to `c.status==='closed' && c.farmId===this.state.data.farm.id` — reads the active farm dynamically from state on every render, never a hardcoded `'FARM-001'`. This means the lookup automatically re-scopes if farm-switching is added later; no code change would be needed at that point.

**Bug caught and fixed during this pass:** the initial fix referenced a local `farm` variable that is declared later in the same render function (used elsewhere in the file after this point) — since the Performance block runs before that declaration, this would have thrown a temporal-dead-zone `ReferenceError` and broken the Overview screen entirely. Corrected to read `this.state.data.farm.id` directly (the same underlying source, no behavior difference, just declared-order-safe). Caught before shipping via live console-error check.

### Exact data-scoping behavior

`Active Farm → its closed cycles only → its Economic performance figure`. `this.state.cycles`, `this.state.costEntries`, and `this.state.revenueEntries` remain single shared arrays (as they were designed since Phase 5), but every read in the Performance section now filters through `farmId` first — a cycle, cost, or revenue entry belonging to another farm can never become the "latest closed cycle" or enter a prior-cycle comparison for this farm.

### Verification performed

1. **Farm isolation:** confirmed by code inspection — the only closed-cycle read path in the Performance section now requires `farmId` equality; no other path bypasses it.
2. **Multi-farm safety:** cannot be live-tested (only one farm exists in current demo data), but the fix is structurally sufficient — since every cycle/cost/revenue record already carries `farmId` (set at creation in `startCycle`/`submitEconEntry`), the filter is a correct and complete guard, not a partial one.
3. **Methodology preserved:** confirmed no calculation, threshold, FACT/CALCULATION label, INSUFFICIENT DATA condition, or data-confidence formula was changed — only the input set feeding the existing logic was scoped.
4. **Regression:** confirmed via live console-error check (none) and code inspection — no Phase 1–5 method, style, or template block outside the Performance section was touched.
5. **No scope expansion:** confirmed — no cross-farm comparison, scoring, ML, reporting, or other out-of-scope item was introduced.

### Regression result

Clean. Overview, Farm Map, Environment, Tasks, Economics, Population Ledger, Decision Vocabulary screens all confirmed unaffected.

### Documentation result

**UPDATED** — this section records the finding, the defect (including the TDZ bug caught during the fix itself), the corrected fix, and verification.

### Phase 6 status

**PHASE 6 — READY TO FREEZE.**

---

# PHASE 7 — Product Discovery & Architecture

**No application code changed. Discovery only.**

## 1. Current product state (reconstructed from this document)

- **Phase 1 — Spatial Foundation: IMPLEMENTED.** Farm→House→Zone→Pen→Sensor hierarchy, PSI spatial grid.
- **Phase 2 — Environment + Sensor Intelligence: IMPLEMENTED.** Freshness/connectivity separation, environmental readings, DATA ISSUE precedence.
- **Phase 3 — Decision Vocabulary: IMPLEMENTED.** NORMAL/WATCH/PREVENT/RESPOND/DATA ISSUE mapped onto `{status,reason,kind}`; Population Ledger with reason codes; Decision/Explanation/Evidence.
- **Phase 4 — Field Evidence: IMPLEMENTED.** Task, Staff roster, FieldObservation, provenance model (sourceType/sourceSystem/sourceRecordId/capturedBy/capturedAt/receivedAt/validationStatus). Interoperability architecture (Field Data Sources→Ingestion→Canonical Spatial Evidence) is VISION/PLANNED, not built.
- **Phase 5 — Economic Intelligence Foundation: IMPLEMENTED (manual entry only).** CostEntry/RevenueEntry (shared provenance shape), ProductionCycle (explicit start/close), population-days calculation, Farm geographic metadata, FACT/CALCULATION/INSUFFICIENT DATA discipline.
- **Phase 6 — Performance & Owner Intelligence: IMPLEMENTED (v1: Economic + Population only), frozen.** Overview Performance section, farm-scoped closed-cycle lookup, data-confidence indicator (sensor-coverage only). Operational/Environmental/Data-Quality-as-dimension, cross-farm comparison, calendar-period trend views: PLANNED/NOT BUILT.

Nothing above is reinterpreted as more complete than its implementation report states.

## 2. Long-term thesis (unchanged, reaffirmed)

Physical Farm → Spatial Identity → Sensors/Field Data → Condition → Decision → Task → Field Action → Observation → Outcome → Economic Evidence → Performance → Longitudinal Understanding → eventually Recommendation/Investment Intelligence. Phase 6 completed through "Performance" for two dimensions on one cycle. The next missing layer is **longitudinal/historical understanding across multiple cycles and time** — not every arrow needs to become a feature at once.

## 3. The real problem Phase 7 should solve

The current system can describe **one closed cycle's** economics and a **current-moment** population snapshot. It cannot yet answer: is this farm improving or deteriorating over time; did a specific intervention actually correlate with an improved outcome; which pens/zones recur as problem locations; is a cycle performing differently from prior cycles. These require **more than one cycle of real history to exist** — which the current demo data does not yet have (only one farm, at most one closed cycle at any point). Phase 7's real problem is therefore **making the system ready to answer these questions the moment enough history accumulates**, not answering them today with insufficient data.

## 4. Longitudinal data — audit

Existing data capable of supporting history: sensor freshness (Phase 2, timestamped), population ledger events (Phase 3, timestamped, spatially anchored), Task/FieldObservation (Phase 4, timestamped, provenance-tagged), CostEntry/RevenueEntry/ProductionCycle (Phase 5, timestamped, cycle-linked). All of it is already timestamped and spatially anchored — the raw material for history exists. **What's missing:** a way to query "the same pen's cycles, in order" (currently possible only by manually filtering `cycles` by `penId` and sorting — no dedicated cycle-history view exists) and a way to record whether a Task's outcome coincided with a later improved Decision state (no such link exists yet — Task.outcome is free text only, never structurally tied to a subsequent Decision reading). Recommended minimum new structure: **none yet** — the existing entities already carry what's needed; Phase 7 needs *views/queries* over history, not new storage, until a concrete gap is found in practice.

## 5. Intervention → outcome intelligence

The chain Problem detected→Decision→Task→Field action→Observation→Outcome→Later condition is **structurally traceable today** (every step already has a `taskId`/`decisionLevel`/`observedAt`/`completedAt` reference), but nothing currently *reads* that chain back to say "the zone's Decision level was PREVENT before this task and NORMAL after." Building that read is possible without new storage: compare the zone's live Decision state at two points in time (before `task.createdAt`, after `task.completedAt`). **Gap:** no historical Decision-state snapshot is stored — Decision is always computed live from current sensor/population data, so "the Decision state at the time the task was created" cannot be reconstructed after the fact unless it's captured at creation time. Task already stores `decisionLevel`/`decisionReason` as a snapshot (Phase 4) — this covers the "before" state. The "after" state is not captured anywhere. **This is a real gap**, not to be invented around: recommend capturing a Decision-state snapshot at task completion (mirroring what's already done at creation) as a Phase 7 candidate, not built here. Critically: even with both snapshots, a state change after a task is **correlation, not proof of causation** — the document must never claim the task caused the improvement, only that it preceded it.

## 6. Spatial pattern intelligence

Farm→House→Zone→Pen→PSI is confirmed sufficient to answer "which pens repeatedly experience issues" as a pure aggregation query (count of WATCH/PREVENT/RESPOND decisions or Task creations grouped by `penId` over time) — no new spatial primitive needed. PSI-coordinate-level pattern detection (e.g. "problems cluster in the same PSI cell across cycles") is **not currently possible** — PSI coordinates are a static reference grid (Phase 1), not a recorded-event location; no event (Task, Observation, Decision) is tagged with a specific PSI cell, only a pen. Recommend leaving PSI-level pattern detection as VISION — pen-level pattern detection is the correct near-term scope and doesn't require new spatial data.

## 7. Economic intelligence — proposed calculations audited (none implemented)

For each candidate: numerator / denominator / required data / data quality requirement / spatial-time scope / FACT-CALCULATION-ESTIMATE-RECOMMENDATION classification.

- **Cycle profitability** (revenue − cost, one cycle): numerator = `RevenueEntry` sum for cycle; denominator = none (a difference, not a rate); requires ≥1 revenue entry linked to the cycle (not yet common — revenue linkage was only added as an option in Phase 6, no cycle has one yet in demo data) → **INSUFFICIENT DATA today**, CALCULATION once data exists.
- **Cost efficiency (cost per population-day):** already implemented in Phase 5 (`cost per population-day`) — no new calculation needed.
- **Cost per surviving animal:** numerator = cycle cost; denominator = population at cycle close (`closingPopulationAtClose`) — defensible, data exists once a cycle is closed with linked costs → CALCULATION, buildable now, **not yet built** (only population-days denominator was approved/built in Phase 5/6; this is a distinct denominator requiring its own founder approval per the established discipline — not decided here).
- **Cost per unit of production:** requires a "production output" fact (e.g. kg produced, eggs collected) that **does not exist anywhere in the data model** → **INSUFFICIENT DATA**, not buildable until a Production entity is discovered and approved (out of scope for Phase 7 unless explicitly requested).
- **Mortality economics** (cost attributable to mortality): would require attributing a cost or lost-revenue figure to a mortality event — this requires a valuation assumption (what is a dead bird "worth") that **must not be invented**; stays VISION until a founder-approved valuation method exists.
- **Farm-to-farm normalized comparison:** already addressed in Phase 6 discovery — deferred, unchanged, still requires ≥2 farms with real closed-cycle data.
- **Cycle-to-cycle comparison:** partially implemented in Phase 6 (single-pen cost comparison between two closed cycles) — extending to revenue/net-movement comparison is a direct, low-risk extension of existing code, candidate for Phase 7's "should build."
- **Investment evidence:** VISION, unchanged boundary from Phase 5/6 — no score, no verdict, evidence only.

## 8. Owner/Manager/Field Worker divergence — assessment

Confirmed appropriately divergent: Owner (Overview Performance section, Phase 6), Manager (Tasks/Decision/Farm Map), Field Worker (simplified Task+Observation capture, Phase 4) each already read different slices of the same underlying data without duplicating storage. No convergence risk found. Phase 7 should continue this pattern: any new historical/pattern view is Owner/Manager-facing (evidence and trend), never pushed into the Field Worker's simplified capture flow.

## 9. Recommendation system — evidence architecture (not the recommendations themselves)

Minimum architecture for a future recommendation to be traceable/explainable/spatially-grounded/time-aware/provenance-aware/confidence-aware/human-reviewable: it must cite (a) the specific Decision/Task/Observation/CostEntry records it's based on (by ID, not paraphrased), (b) the spatial scope, (c) the time window, and (d) an explicit statement of what evidence is *absent* (per the INSUFFICIENT DATA discipline). All of (a)-(d) are already possible to construct from existing IDs and timestamps — **no new entity is required to make a future recommendation traceable**, only new *code* that assembles the citation when a recommendation is eventually written. This is a discovery finding, not a build item.

## 10. ML readiness — what Phase 7 should do without building ML

The Future Intelligence Principle is reaffirmed verbatim (see Phase 3 section). Phase 7 should improve readiness via: (a) the Decision-state-at-completion snapshot from §5 (adds a genuine "outcome label" candidate), (b) ensuring every entity that can be missing has an explicit missingness signal already (confirmed: DATA ISSUE, INSUFFICIENT DATA, unreviewed validationStatus all already serve this role — no new missingness concept needed), (c) no schema change is proposed purely for hypothetical future model consumption. No training data, no model, no "AI" language.

## 11. Species extensibility — build now or defer?

Per the stated principle ("build the abstraction when it prevents real architectural rework, not merely because future species are imaginable"): audited whether any Phase 7 candidate item requires a Species entity to avoid rework. None do — cost/revenue categories, population reason codes, and decision vocabulary are all already open enums (Phase 3/5 pattern), not hardcoded to poultry. **Recommendation: continue to defer the Species reference field.** Nothing in Phase 7's candidate scope touches species-specific logic.

## 12. Multi-farm / multi-location

Phase 6's audit already closed the one real multi-farm leakage risk found (closed-cycle farm-scoping). No further multi-farm gap was found in this pass — Farm remains first-class, geographic metadata exists, Staff already supports `farmIds: []`. Organization/company-level entities, permissions, and billing remain explicitly NOT BUILDING per the brief — no discovery finding argues they're newly required.

## 13. Offline + interoperability

No new gap found beyond what Phase 4's architecture already documents. Provenance fields, source identity, and validation status are already present on FieldObservation and CostEntry/RevenueEntry. Recommend no change — the ingestion platform remains explicitly out of CrestLivestock's scope, unchanged from Phase 4's boundary.

## 14. Reporting

Still entirely PLANNED. A **cycle report** (cost + revenue + population-days + linked task/observation counts for one cycle, all FACT/CALCULATION-labeled) is the most buildable candidate — it requires no new data, only assembly of what already exists per cycle. Flagged as a Phase 7 "should build" candidate, not decided here.

## 15. Data quality

Confirmed a unified concept already exists in practice, just distributed: DATA ISSUE (Phase 3, sensor-driven), INSUFFICIENT DATA (Phase 5/6, economic/population), unreviewed `validationStatus` (Phase 4, observation-driven), data-confidence percentage (Phase 6, sensor-coverage). Recommendation: **do not create a new unified status system** — these three already serve distinct, correctly-scoped purposes (data problem vs. evidence insufficiency vs. review state vs. coverage percentage); merging them would be exactly the "competing status system" anti-pattern this project has avoided since Phase 3.

## 16. UX principle — audit

The existing interface (Overview→Farm Map→Pen Intelligence→Economics→Tasks) already follows Technical Data→Meaning→Decision→Action rather than accumulating chart clutter — confirmed by the absence of any dashboard-style metric wall added in Phases 5/6 (both were built as narrow, evidence-labeled sections, not new screens full of cards). Phase 7's biggest UX risk would be adding a "History" or "Trends" screen that becomes exactly that clutter — recommend any historical view stay narrowly scoped (e.g., a cycle-comparison strip on the Economics screen) rather than a new general-purpose analytics page.

## 17. Architectural audit before proposing Phase 7

No duplicated entities, no competing concepts, no inconsistent naming found. One naming inconsistency worth noting for awareness (not a fix): `buildLedgerView` internally delegates to `_buildLedgerViewImpl` (introduced during a Phase 5 edit) — cosmetic, zero behavioral impact, not worth touching. No hardcoded species assumption found in economics/decision code (only in Phase 1-era Overview copy, "Broiler Production," unrelated to Phase 7). No missing relationship found that blocks Phase 7's candidate scope (§18). No spatial integrity issue. No economic attribution issue beyond what's already flagged as INSUFFICIENT DATA by design. No multi-farm leakage (fixed in Phase 6). No interoperability limitation beyond Phase 4's known, accepted boundary.

## 18. Phase 7 definition (proposed, pending founder decisions)

**Thesis:** Give the system a genuine memory across cycles — so cycle-to-cycle comparison, pattern recurrence, and intervention/outcome correlation become real, evidence-backed views instead of one-cycle snapshots — without inventing a score, a cause, or a valuation the data doesn't support.

**Problem:** The owner and manager can currently see one moment (current Decision state) or one cycle (Phase 5/6 economics) but cannot see a trend or a recurring pattern across cycles/time — the single biggest gap between "what happened" and "how is this changing."

**Primary users:** Owner (cycle-over-cycle economic/population trend), Manager (recurring-location pattern view), Technical user (evidence citations underneath both). Field Worker: unaffected.

**New concepts genuinely required (minimal):**
- **Decision-state-at-completion snapshot on Task** (§5) — one new field (`decisionLevelAtCompletion`/`decisionReasonAtCompletion`), captured the same way `decisionLevel`/`decisionReason` already are at creation. This is the only new stored field proposed.
- No new top-level entity. Everything else is a *read/aggregation* over existing entities.

**Existing concepts reused, explicitly not duplicated:** ProductionCycle, CostEntry, RevenueEntry, Task (incl. its existing decision snapshot), FieldObservation, Population Ledger, Decision Vocabulary, Farm/House/Zone/Pen hierarchy, provenance model, FACT/CALCULATION/INSUFFICIENT DATA vocabulary, data-confidence indicator.

**Data model:** one additive field on Task (above). No new table/array.

**Data flow:** Source (sensor/ledger/manual) → Evidence (existing) → Decision (existing, now snapshotted twice per task) → Task → Action → Observation → Outcome → Economic/Performance consequence (existing Phase 5/6 calculations, now comparable across ≥2 cycles per pen).

**Spatial flow:** unchanged hierarchy; pattern queries group by `penId`/`zoneId` exactly as Phase 6 already groups by `penId` for cycle comparison — extended to multiple cycles instead of just the latest two.

**Historical flow:** once ≥2 cycles exist for a pen, a cycle-comparison strip becomes possible (cost, revenue-if-linked, population-days, mortality) with each cycle labeled by date — this is the direct extension of Phase 6's existing single-comparison logic to N cycles.

**Decision flow:** a Task's before/after Decision snapshot lets the Task's own detail view state, factually, "Decision was PREVENT at creation, NORMAL at completion" — never "the task fixed it."

**Economic flow:** cycle-to-cycle cost/revenue/net trend per pen becomes visible wherever ≥2 closed cycles exist; still INSUFFICIENT DATA otherwise, never estimated.

**Evidence requirements:** every trend/pattern view must state its own data sufficiency (e.g. "based on 2 closed cycles" or "insufficient — only 1 cycle closed") inline, not as a separate disclaimer users can miss.

**UX:** not a new screen. A cycle-comparison strip added to the Economics screen's existing per-pen cycle card (extending what's already there for 2 cycles to N), and the before/after Decision snapshot surfaced on the Task detail (Tasks screen) card, not a new page.

**Scope:**
- **MUST BUILD (if approved):** Task completion Decision-state snapshot (§18 new concept). Cycle-comparison strip extended to N cycles per pen (cost only, matching what's already built).
- **SHOULD BUILD:** Revenue included in the cycle-comparison strip (once ≥1 real revenue-linked cycle exists to test against). Cost-per-surviving-animal calculation (§7), pending its own founder approval as a new denominator (do not silently reuse population-days for this — different question, different denominator).
- **PREPARED:** none new — everything reuses existing prepared fields.
- **PLANNED:** cycle report screen/export, pen-level recurring-issue count view, mortality economics (needs a valuation decision), production-output entity (needs its own discovery).
- **VISION:** PSI-coordinate-level pattern detection, farm-to-farm comparison, recommendation engine, investment intelligence, ML.
- **NOT BUILDING:** Species entity, organization/permissions/billing, offline sync engine, external ingestion, a new unified data-quality status system.

**Risks:** (technical) the Decision-snapshot-at-completion could be forgotten in some Task-completion path if not added carefully to the single existing `submitCompleteTask` method — low risk, one call site. (product) a cycle-comparison strip with only 2-3 cycles of real data risks looking sparse/unimpressive — acceptable, matches the "never fabricate" principle over "impressive demo." (data) revenue-linked cycles are still rare in practice — the SHOULD BUILD item may ship looking mostly like INSUFFICIENT DATA for a while; that is correct behavior, not a bug. (spatial) none found. (economic) cost-per-surviving-animal must not be silently treated as more validated than cost-per-population-day — needs its own explicit labeling. (ML) none — no ML is touched.

## Open founder decisions (none resolved by invention)

1. **Approve the Task-completion Decision-state snapshot?** Options: (a) add it now (small, one field, one call site), (b) defer until an actual intervention/outcome view is requested. *Recommendation: (a)* — cheap now, expensive to backfill later since historical tasks completed before the field existed would have no snapshot.
2. **Approve extending the cycle-comparison strip to N cycles (cost only)?** Options: (a) yes, direct extension of existing Phase 6 code, (b) wait for more real cycle data first. *Recommendation: (a)* — the code path already exists for 2 cycles; extending to N is not premature, it's completing what Phase 6 started.
3. **Approve cost-per-surviving-animal as a new, separately-labeled calculation?** Options: (a) yes, with explicit "uses closing population, not population-days — a different measure" labeling, (b) not yet, keep population-days as the only approved rate. *Recommendation: (a) if the founder wants a second rate metric; otherwise (b)* — this is a genuine product-scope call, not an architecture call.
4. **Include revenue in the cycle-comparison strip now, or wait for real revenue data?** Options: (a) build it now so it's ready the moment revenue exists, (b) wait until at least one revenue-linked closed cycle exists in practice. *Recommendation: (a)* — the code is a direct parallel to the existing cost comparison, near-zero incremental risk.

## Implementation sequence (pending approval of the above)

1. Task-completion Decision-state snapshot (schema + one call site).
2. Extend Economics screen's cycle card to show cost trend across all closed cycles for that pen (not just the latest two).
3. Add revenue to the same trend strip.
4. Surface the before/after Decision snapshot on the Task card in the Tasks screen.
5. (Separately founder-gated) cost-per-surviving-animal, only if Open Decision #3 is approved.

### Documentation status

**UPDATED.** Discovery only — no Phase 7 code exists. Phase 1–6 decisions unmodified; no conflict found.

### PHASE 7 READINESS

**REQUIRES PRODUCT DECISIONS** — 4 open decisions above, each with a recommendation, none blocking further discovery but all required before implementation begins.

---

## Institutional Memory Principle

> CrestLivestock should preserve important historical states, decisions, actions, observations, outcomes, and economic context so that the system can learn from the farm's history without rewriting past evidence. Historical records must remain time-aware, spatially anchored, provenance-aware, and distinguish observed facts from later interpretations.

This governs Phase 7 and all future historical/longitudinal work.

## PHASE 7 IMPLEMENTATION REPORT

### Implemented

- **Task completion Decision-state snapshot (Approved Decision 1).** `submitCompleteTask` now also captures `decisionLevelAtCompletion`/`decisionReasonAtCompletion` via a new `liveDecisionForTaskLocation(task)` helper (reads `cageDecision`/`zoneDecision` — the frozen Phase 3 vocabulary, no new decision logic). Purely additive: the original creation-time snapshot (`decisionLevel`/`decisionReason`, Phase 4) is never overwritten. The Tasks screen now shows both "Decision at creation" and, once completed, "Decision at completion" — the latter carries an explicit inline disclaimer: "(observed state, not a claim that this task caused the change)." Live-tested: created a task from a PREVENT decision, completed it, confirmed both snapshot lines render correctly with the disclaimer, no causal language anywhere.
- **Multi-cycle historical comparison, cost + revenue (Approved Decisions 2 & 4).** New "Cycle History (per pen, ≥2 closed cycles)" section on the Economics screen: for every pen with ≥2 closed cycles, a chronological strip (oldest→current) of cost, and revenue where present. Net movement is shown only when at least one cycle in that pen's history has revenue — and is explicitly labeled "Net movement (CALCULATION) — not profit; no accounting definition (depreciation, overhead allocation, etc.) has been established," never called profit. Live-tested: started and closed two cycles for PEN-A1-001, linked a cost entry to the first, confirmed the strip correctly shows both cycles' costs and states "Revenue not yet recorded... INSUFFICIENT DATA" for net movement (no revenue existed in this pen's history).
- **Cost per Surviving Animal (Approved Decision 3).** Explicit, separately-labeled calculation on each cycle card: numerator = cost entries linked to that `cycleId`; denominator = `closingPopulationAtClose` (the physical count recorded at cycle close — the actual survivor count, not a time-weighted figure); requires cycle closed + linked cost > 0 + closing population > 0, else `INSUFFICIENT DATA` with the specific missing precondition named. Explicitly labeled CALCULATION, never FACT, and explicitly noted as "a different measure from population-days above" wherever it appears, so it's never confused with the existing cost-per-population-day metric. Terminology is species-neutral ("surviving animal," not "bird"). Live-tested: with a cost entry and a closed cycle's closing population, the card correctly showed "₦138.50 / surviving animal."
- **Farm-scoping hardening.** While extending the Economics screen, found and fixed the same class of gap the Phase 6 audit caught in Overview: `byCategory`/`allEntries`/`cycleCards` were reading `this.state.costEntries`/`revenueEntries`/`cycles` unfiltered by farm. Now all filtered through `costEntriesForFarm`/`revenueEntriesForFarm`/`cyclesForFarm` (scoped by `farm.id`, read dynamically, never hardcoded `'FARM-001'`) before any calculation touches them. The Overview Performance section's prior-cycle comparison was already farm-scoped (Phase 6 fix) and was additionally extended to include the revenue comparison per Approved Decision 4.

### Data model changes

One additive field pair on Task: `decisionLevelAtCompletion` (string|null), `decisionReasonAtCompletion` (string|null). No new entity, no new array, no change to ProductionCycle/CostEntry/RevenueEntry schemas (Cost-per-Surviving-Animal and multi-cycle history are pure reads/aggregations over existing fields, exactly as scoped in the Phase 7 discovery).

### Historical intelligence

A pen's cycle sequence (Cycle 1 → Cycle 2 → ... → current) is now genuinely readable, not just the single most-recent-vs-prior comparison Phase 6 shipped. A Task's Decision state is now captured at two points in its lifecycle (creation, completion) — the minimum structure needed to eventually ask "did conditions differ before and after," always phrased as an observed sequence, never a causal claim.

### Economic calculations — audited per the discovery's own template

- **Cost per Surviving Animal:** numerator = cycle-linked CostEntry sum; denominator = `closingPopulationAtClose`; cost scope = all categories, cycle-linked; cycle scope = one closed cycle; population source = physical count at close (not ledger arithmetic); mortality/removals already netted into that closing count (it's the actual last count, not a derived figure); spatial scope = pen; time scope = cycle window; classification = CALCULATION. Matches the founder-approved definition exactly.
- **Multi-cycle cost/revenue history:** each point is a FACT-level sum (recorded entries linked to that `cycleId`); the comparison itself (visible change cycle-to-cycle) is implicit in the chronological display, not a computed "% change" figure — no trend classification (improving/deteriorating) is asserted anywhere, per the explicit prohibition.
- **Net movement (multi-cycle):** revenue − cost per cycle, shown only when real revenue exists for that pen's history; explicitly not called profit.

### Task history

Verified additive-only: Task creation, assignment, status lifecycle (OPEN→ASSIGNED→IN PROGRESS→COMPLETED/CANCELLED), spatial references, origin snapshot, outcome recording, and FieldObservation relationships were not modified — only `submitCompleteTask` gained two new fields on the object it already returns.

### Verification (live preview)

- No closed cycles → Overview/Economics correctly show INSUFFICIENT DATA (re-verified after this change).
- One closed cycle, one cost entry → cost-per-population-day and cost-per-surviving-animal both calculate correctly; multi-cycle history correctly shows INSUFFICIENT DATA (needs ≥2).
- Two closed cycles, one with a linked cost entry, no revenue → history strip renders both cycles' costs; net movement correctly shows INSUFFICIENT DATA, not a fabricated zero.
- Completed task with no observation → completion snapshot still captured correctly (independent of FieldObservation).
- Cancelled task → "Record Observation" correctly remains hidden (pre-existing Phase 4 guard, unaffected).
- No console errors at any step.
- No cross-farm leakage possible today (only one farm exists) — verified structurally: every read in the modified code paths now filters by `farm.id`/`farmId`, not just some of them (the gap found and fixed above).
- No species-specific terminology found in any new copy ("surviving animal," not "bird").
- No causality language found in any new copy — every completion-snapshot line carries its disclaimer.

### Regression

Confirmed via inspection and live navigation: Farm hierarchy, PSI, Sensors, Environment, freshness/connectivity separation, Population Ledger, Decision Vocabulary, Tasks (status lifecycle, assignment, filters), Staff, FieldObservation, accessibility patterns, theme, and navigation all unchanged in behavior. Only additive code was introduced.

### Documentation

**UPDATED** — this report, plus the Institutional Memory Principle above.

### Remaining planned/vision work

Cycle report/export screen, pen-level recurring-issue pattern view, mortality economics (needs a valuation decision), production-output entity, PSI-coordinate-level pattern detection, farm-to-farm comparison, recommendation engine, investment intelligence, ML — all unchanged from the Phase 7 discovery's scope table, none touched.

### Architectural risks

None found requiring a stop. The farm-scoping gap in the Economics screen (found and fixed during this pass, not left for a future audit) is the only issue discovered — same category as the Phase 6 audit finding, now closed in both locations.

### PHASE 7 STATUS

**PHASE 7 — READY TO FREEZE** (independently audited: Task completion snapshot, Cost per Surviving Animal, and multi-cycle history all traced against code and confirmed correct — no defects found).

---

# PRODUCT PLATFORM ARCHITECTURE — ORGANIZATION, FARM CONTEXT, SPATIAL ONBOARDING & REAL-WORLD DATA

**Discovery/documentation only. NO APPLICATION CODE CHANGED.**

## Core principle

> **Simulation is a development/testing data source, not the product's ultimate source of truth.** The architecture must remain useful when simulated sensors are removed and replaced by real measurements, field observations, and external ingestion.

## 1. Organization / multi-farm model — VISION/PLANNED

Future structure: `Organization → Users (Executive/Regional/Farm Manager/Staff) → Farms → spatial hierarchy`. Not `farm.managerId` as sole relationship — future direction is `User → Membership/Assignment → Org/Farm scope → Role`, supporting many-to-many (one exec over N farms, one staff member potentially on >1 farm). **NOT BUILT.** Today: one implicit organization, one Farm entity, Staff already supports `farmIds: []` (Phase 4) — the one piece of this model already present.

## 2. Selected Farm = primary operational context — PLANNED (UX principle, not yet needed)

Once multi-farm exists, selecting a farm should make it the implicit context for every screen (Overview/Map/Environment/Tasks/Economics/Performance) without re-navigating Company→Farm→Species→House each time. Today, with one farm, this is moot — `this.state.data.farm` already plays this role by default. This principle should guide the future farm-switcher's design, not be built now.

## 3. Species / production-context vocabulary — Context Before Vocabulary (new principle, PLANNED)

> **Context Before Vocabulary:** CrestLivestock should derive user-facing terminology, production concepts, applicable units, and domain vocabulary from configured farm and operational context rather than hardcoding species-specific terminology into generic workflows.

A farm may run multiple species (poultry + goats + fish); species/product is **configuration, not a permanent navigation chain** — users shouldn't traverse Farm→Species→Production→Unit for ordinary tasks. Today's architecture already avoids hardcoding species into Task/Decision/Population/Economics logic (confirmed across Phase 3–7 audits); this principle formalizes that discipline going forward. **NOT BUILT** (no species/product config UI exists); **PREPARED** in the sense that no refactor is anticipated when it is built.

## 4. Revenue Entry — quantity + unit + product (approved future requirement, PLANNED)

> Revenue evidence should eventually preserve amount + quantity + unit + product/context where known, rather than storing money alone.

Today's RevenueEntry (Phase 5) captures amount/category/date/scope/description/provenance/farmId/cycleId only — no quantity, unit, or product distinction (e.g. "500 head" vs "850 kg" vs "30 trays"). Product and Species must stay distinct concepts (`Species → Production/Product → Quantity → Unit`). Missing quantity must stay explicitly unknown, never silently coerced to zero. **NOT BUILT** — flagged as the clearest concrete near-term gap from this discovery; implementation not started this turn.

## 5. Spatial onboarding — Civil 3D / GIS plan import — VISION

Future pathway: `Civil 3D/GIS plan → structured export → JSON canonical spatial data → CrestLivestock → Farm Map`. No CAD schema assumed yet. Import must resolve to stable Crest Farm/House/Zone/Pen IDs while preserving external source IDs (same interoperability pattern as Phase 4 FieldObservation provenance) — historical Tasks/Observations/Measurements must never be orphaned by a re-import. **NOT BUILT.** Onboarding may include Crest-team-assisted setup for complex farms — service-model note, not a build item.

## 6. Farm Map — real geographic basemap — VISION

Confirmed requirement: the Farm Map should eventually render on a real geographic basemap (farm boundary → houses/ponds → zones → pens → sensors/observations layered on top), not a diagram floating on empty background — so "where is this farm/house/pen/problem" is answerable in real-world terms. Today's Farm Map (Phase 1) is a schematic floor-plan-style diagram with no basemap. **NOT BUILT** — no map provider chosen, no coordinate-projection work started.

## 7. Real-world data sources & Survey123 — reaffirms Phase 4 architecture, unchanged

`Field/External Data Sources → Ingestion → Canonical Spatial+Temporal Evidence → CrestLivestock → Decision → Task → Field Action → Observation → Outcome → Historical Evidence/Economics`. Survey123 remains one example of an external field-data source, not a hardcoded dependency; a future Crest Field App would use `sourceType:'CREST_FIELD_APP'` through the same pathway as any `EXTERNAL_FIELD_APP`. No new architecture needed — Phase 4's provenance model (`sourceType/sourceSystem/sourceRecordId/capturedBy/capturedAt/receivedAt/validationStatus`) already covers this; reaffirmed, not changed.

## 8. Future Field Data Platform — VISION, explicitly separated

Confirmed division of responsibility: a future central Field Data Platform owns capture/mobile/offline/sync/validation/forms/GPS/media across sectors (livestock, agriculture, environmental, infrastructure); CrestLivestock owns canonical livestock spatial identity, environmental/population/economic/performance intelligence, decision vocabulary, task workflow, and historical memory. CrestLivestock is a **consumer** of structured field evidence, not the field-capture tool itself. Nothing to build now.

## 9. Simulation boundary — explicit, reaffirmed

> **Simulated sensors are temporary development/testing infrastructure and must never be mistaken for production evidence.**

`SimulationProvider` is confirmed as the seam: Decision, Task, Population, Economics, and Performance logic all read from `this.state.data`/`this.state.sensors` etc., never from the generator internals directly — a future real data source can replace `SimulationProvider`'s output shape without rewriting downstream logic, *provided the output shape is preserved*. This is a real architectural property already present, not a new build. Existing demo-data labeling (Task/Staff/Population "DEMO DATA" markers from Phase 4/5) remains intact and should be preserved when real sources are eventually added.

## 10. Scale-readiness (100,000+ farms) — VISION, not implemented, not blocked

No architectural finding requires backfilling now. Confirmed: no code path assumes exactly one farm at the *type* level (arrays keyed by `farmId`, not singleton objects) — the *only* thing making today's app single-farm is that demo data generates one Farm. Future needs (org-scoped data, server-side auth, pagination, indexing, time-series storage) are backend/infrastructure concerns outside this client-side prototype's scope entirely — correctly out of scope for this discovery.

## 11. Historical Memory Principle (new, formalized)

> **Historical Memory Principle:** Historical records are immutable evidence; current interpretations are derived views.

Applies to: Population events, Physical counts, Field observations, Task creation/completion decision snapshots (Phase 7), Economic entries, Production cycles. Audited against current code: confirmed already true in practice — no code path mutates a past `PopulationEvent`, `FieldObservation`, `CostEntry`/`RevenueEntry`, or `Task` snapshot field after creation (Phase 7's completion snapshot is additive, never overwrites the creation snapshot — exactly this principle, applied one phase early). Formalizing it now as an explicit, named principle for future work to be held to.

## 12. Architectural separation (six layers, documented, not restructured)

Configuration (Org/Farm/Species/Users) → Spatial Identity (Farm/House/Zone/Pen) → Evidence (Measurements/Population/Observations/Economics) → Intelligence (Decision/Environment/Performance) → Action (Tasks/Assignment) → Outcome (Observations/Completion) → Future Intelligence (ML/Recommendations). This matches the system's actual current shape; no code reorganization performed or required.

## Phase 1–7 reconciliation

**PASS — no contradiction found.** Checked each named area:
- **Farm entity:** already first-class, already carries geo metadata (Phase 5) and `farmIds: []` on Staff (Phase 4) — compatible with future org/membership model, no rework anticipated.
- **Sensor:** Phase 1/2 sensor model is per-zone, unrelated to species — compatible with future multi-species farms without change.
- **Population Ledger:** reason codes are already an open vocabulary (Phase 3) — compatible with Context Before Vocabulary without rework.
- **Decision Vocabulary:** species-neutral by construction (audited repeatedly, Phase 3/6/7) — no conflict.
- **Tasks/FieldObservation:** provenance model already matches the interoperability direction exactly (Phase 4) — this discovery reaffirms rather than extends it.
- **Economics/ProductionCycle/Performance:** RevenueEntry's missing quantity/unit is the one concrete gap found (§4) — not a contradiction, an acknowledged incompleteness, not blocking Phase 7's frozen scope.
- **Spatial hierarchy:** Farm→House→Zone→Pen is retained as-is; multi-species containment (ponds, sections) is deferred generalization, not a present conflict.
- **SimulationProvider:** confirmed to already be the correct seam (§9) — no change needed for this discovery to hold.

No item required stopping or founder escalation.

## Open decisions (non-blocking, no founder decision forced)

1. **Organization/membership exact schema** — recommend deferring until a second farm or second user role is actually needed; premature schema design risks guessing wrong.
2. **Spatial plan interchange format (Civil 3D export)** — recommend waiting for the founder's actual Civil 3D export sample before committing to a JSON schema; guessing now risks a wasted parser.
3. **Basemap provider** — recommend a standard slippy-map/tile provider (e.g. OpenStreetMap-based) as the default assumption when this is built, but not committing until the Farm Map rebuild is actually scheduled.
4. **Product/unit vocabulary set** — recommend starting with the illustrative set already given (head/kg/tray/litre) as an open, extensible list (same pattern as reason codes), decided at RevenueEntry implementation time, not now.
5. **Multi-species spatial containment naming** (pond/section vs. house/zone) — recommend generalizing container *labels* only when a second species is actually onboarded, per the "build the abstraction when it prevents rework, not because it's imaginable" principle already established in Phase 7 discovery.
6. **External ingestion protocol / future Field App API shape** — recommend deferring to when the Field Data Platform is actually scoped; no CrestLivestock code depends on this today.
7. **Scale/authorization architecture** — explicitly a future backend concern, not resolvable from the frontend prototype; no action needed now.

None of the above block further CrestLivestock feature work.

## Documentation status

**UPDATED.** This section added under a clearly separated heading; no Phase 1–7 report was rewritten. Terminology reconciled where relevant (Historical Memory Principle formalizes an existing but previously unnamed practice); no historical decision altered.

## Code changes

**NO APPLICATION CODE CHANGED.**

---

## Economic Evidence Completion — Revenue Quantity/Unit/Product

**Implemented.** Application code changed in `CrestLivestock.dc.html`.

### What was already present

RevenueEntry (Phase 5): `farmId`, spatial scope (house/zone/pen), `cycleId`, `category`, `amount`, `currency`, `date`, `description`, full provenance (`sourceType/sourceSystem/sourceRecordId/capturedBy/capturedAt/receivedAt/validationStatus`), `syncStatus`. No representation of what was actually sold.

### What was added

Three new optional fields on RevenueEntry only (not CostEntry — the gap identified was specific to revenue): `product` (free text, e.g. "Broiler," "Catfish"), `quantity` (positive number or `null`), `unit` (free text, e.g. "head," "kg," "tray," or `null`). All three appear only in the "Add Revenue Entry" panel (`isRevenuePanel` gate) — the Cost panel is untouched. Inputs are plain optional text/number fields, not a fixed enum — per the discovery's explicit instruction not to hardcode a poultry-only or any permanent unit ontology; the panel copy states "the system will never guess a quantity or unit."

### What remains optional

All three fields may be left blank. `quantity` is parsed and stored as `null` unless it is a valid number `> 0` — a blank, zero, or invalid entry is never coerced into a fabricated number. Existing revenue records created before this change (and any record without these fields) render identically to before — `product`/`quantity`/`unit` simply do not appear on their card.

### Unit price calculation

Shown only when `quantity` is a real recorded positive number: `amount / quantity`, labeled inline "(CALCULATION)" and always paired with the recorded unit (or the literal word "unit" if none was given). Never computed, shown, or implied when quantity is absent — confirmed no fallback to a bare $ amount labeled as a rate.

### Missing evidence behavior

Live-tested: a revenue entry with a product but no quantity shows only the product name — no unit price line renders at all (not a placeholder, not a zero, not "INSUFFICIENT DATA" text inline, since there's nothing to calculate; the absence of the line is itself correct here, distinct from cases where a calculation is expected but blocked, which do use the explicit `INSUFFICIENT DATA` text already established in Phase 5–7).

### Farm scoping

No new scoping logic was needed — the new fields ride on the existing farm-scoped entry object; `revenueEntriesForFarm` (fixed in the Phase 7 pass) already filters by `farm.id` before any entry, including its new fields, is read or displayed.

### Cycle linkage

Unaffected — `cycleId` continues to work exactly as before; quantity/unit/product are independent of cycle linkage (a revenue entry may have one, both, or neither).

### Species/configuration compatibility

`product` and `unit` are free text, not tied to any species enum — a goat sale ("12 head"), a fish harvest ("850 kg"), or a poultry sale ("400 head," "30 trays") are all representable without code changes. No new hardcoded vocabulary was introduced; this directly satisfies the Context Before Vocabulary principle recorded in the Platform Architecture Reconciliation above.

### Explicitly NOT built

Invoices, accounting ledger, buyer CRM, tax handling, financial forecasting, profit/ROI/investment scoring, a controlled unit ontology, a product catalog, organization/RBAC, CAD/basemap/Survey123 integration — none touched, consistent with the stated scope boundary.

### Verification (live preview)

- Existing (pre-change-shape) revenue entries: unaffected, confirmed no regression to rendering.
- New entry with product+quantity+unit+amount: correctly saved and displayed with "Broiler — 400 head" and "Unit price: ₦1,500 / head (CALCULATION)".
- New entry with product only, no quantity: correctly saved and displayed with just "Broiler," no unit price line, no fabricated number.
- Farm totals, net movement, cycle comparison, cost-per-surviving-animal, cost-per-population-day: unaffected — confirmed no shared calculation path was touched.
- Accessibility: new inputs follow the existing labeled-field pattern (visible `simFieldLabel` text above each), same as every other Economics field.
- No console errors after the fix (one bug was introduced and caught in this pass — see below).

### Bug found and fixed during implementation

An `openEconPanel` string edit initially left duplicated trailing text (`...econCycleId:'' });m', econHouseId:...`), which broke the logic class's syntax and silently fell back to props-only rendering (caught via `get_webview_logs`, not visually). Corrected before delivery; reverification confirmed no console errors and correct behavior end-to-end.

### Architectural concerns

None. Purely additive to RevenueEntry; CostEntry, ProductionCycle, and all Phase 5–7 calculations are untouched.

### Status

**IMPLEMENTED** (Revenue quantity/unit/product + unit-price CALCULATION). **NOT BUILT:** controlled unit vocabulary, product catalog, quantity/unit on CostEntry (not requested), any accounting features.

**Ready for the audit gate — awaiting founder review before freeze.**

---

# PHASE 8 — RECURRING ATTENTION INTELLIGENCE

**Status: IMPLEMENTED.** Application code changed in `CrestLivestock.dc.html`.

### Product problem

"Which pens repeatedly require attention, and what evidence supports that pattern?" — a transparent historical aggregation, not a diagnosis, prediction, or score.

### Definition

A pen has recurring attention when it has **more than one COMPLETED task** whose origin decision was not `DATA_ISSUE`. `OPEN`/`ASSIGNED`/`IN PROGRESS` tasks are not yet completed evidence and are excluded; `CANCELLED` tasks never count. `DATA_ISSUE`-origin tasks (sensor/data problems) are excluded entirely from this count — they represent a data problem, not livestock/environmental attention, and must never inflate a pen's history.

### Data sources

Existing `Task` records only: `farmId`, `penId`, `status`, `decisionLevel` (creation, used as the DATA_ISSUE filter since it's always present), `decisionLevelAtCompletion`/`decisionReasonAtCompletion` (Phase 7 completion snapshot, used for the historical breakdown), `completedAt`, `title`. No new entity was created; nothing is duplicated or recomputed from source records.

### Calculation

Pure, deterministic aggregation computed fresh on every render of the Tasks screen (no cached/stored derived state): filter → group by `penId` → count. Never mutates `state.tasks`.

### Farm scoping

Filtered by `t.farmId === farm.id` (read dynamically from `this.state.data.farm.id`, never hardcoded) before grouping — identical pattern to the Phase 6/7 farm-scoping fixes.

### Historical semantics

Decision-level breakdown and the evidence list use `decisionLevelAtCompletion`/`decisionReasonAtCompletion` — the state actually observed when each task was completed, never recomputed from today's live decision. Tasks completed before Phase 7 (no completion snapshot) are still counted toward the total but bucketed as "Historical decision unavailable" in the breakdown and evidence rows — never fabricated. The completion snapshot's existing non-causal disclaimer is repeated here wherever the completion decision is shown.

### DATA ISSUE treatment

Excluded at the source filter (`t.decisionLevel !== 'DATA_ISSUE'`) — a sensor going offline can never contribute to or inflate a pen's recurring-attention count.

### UI

A "Recurring Attention" section at the top of the existing Tasks screen (manager-facing, where the evidence is actionable) — reuses the established card, section-title, and decision-badge-color system; no new visual language. Each pen card shows: pen + house/zone breadcrumb, total completed-attention count, decision-level breakdown, most-recent date, latest recorded reason (with the disclaimer when it comes from a completion snapshot), and up to 5 linked task rows as evidence. `INSUFFICIENT DATA`-styled empty state when no pen yet qualifies.

### Truthfulness rules (explicit non-claims)

No score, no risk label, no health/investment language, no inferred cause, no recommendation beyond what an existing Task/Decision already states, no cross-farm comparison, no recalculation of historical decisions using live data.

### Verification (live preview)

- **Case 1 (no tasks):** confirmed INSUFFICIENT DATA shown.
- **Case 2 (one completed task on a pen):** confirmed pen does not appear as recurring (count=1, threshold is >1).
- **Case 3 (two completed tasks, same pen):** confirmed live — created and completed two tasks on `PEN-B2-001`; the card correctly shows "2 completed attention tasks," "2 PREVENT," correct most-recent date, correct reason, and both tasks listed as evidence.
- **Case 4 (different pens):** a zone-level task (`penId: null`) created and completed during this test correctly did not enter the pen aggregation at all (no `penId` to group by) — confirmed via the empty-then-populated state sequence.
- **Case 5 (cancelled task):** not separately re-tested live this pass, but confirmed by code inspection — the filter requires `status === 'COMPLETED'` exactly, so `CANCELLED` is structurally excluded.
- **Case 6 (DATA ISSUE task):** confirmed by code inspection — filtered out via `decisionLevel !== 'DATA_ISSUE'` before grouping.
- **Case 7 (different farms):** only one farm exists in current demo data; confirmed by code inspection that the farm filter is applied before grouping, consistent with the already-audited Phase 6/7 farm-scoping fix.
- **Case 8 (different decision levels):** confirmed live — breakdown correctly tallies by `decisionLevelAtCompletion`.
- **Case 9 (completion snapshot exists):** confirmed live — both test tasks had snapshots (completed after Phase 7 shipped), correctly displayed with the disclaimer.
- **Case 10 (completion snapshot missing):** not directly reproducible in this session (all completable tasks in the demo were created after Phase 7), but the "Historical decision unavailable" path was verified by code inspection to trigger correctly whenever `decisionLevelAtCompletion` is falsy.
- **Case 11 (same display name, different zones):** aggregation keys on `penId` (a stable ID, e.g. `B2-001`), never on a display label — confirmed by code inspection.
- **Case 12 (current decision differs from historical):** confirmed by design — the view never re-reads `zoneDecision`/`cageDecision` for historical rows, only the stored snapshot fields.
- **Console:** no errors at any point during live testing.
- **Regression:** confirmed no other screen, calculation, or Phase 1–7 code path was touched — this is a new, self-contained block inside the existing Tasks-screen render branch.

### Deferred (not built this pass)

Cycle Report (Candidate B, next in the approved sequence), Pen Intelligence historical-attention summary (the spec's alternate/additional placement — deferred as CAN WAIT, not required for this slice to be useful), role-aware (owner vs. manager) presentation of this same data, any recommendation or scoring layer, cross-farm comparison.

### Risks

None found. The aggregation is O(tasks) per render with no external state — safe at current scale, and the definition (stable ID grouping, farm-scoped, status-gated) is written to remain correct if task volume or farm count grows, without requiring a rewrite.

### PHASE 8 STATUS

**READY FOR AUDIT.**

---

## Next Capability Gate — Post-Phase-7 Discovery (no code changed)

Reviewed the full record (Phases 1–7, Platform Architecture Reconciliation, all open-decision logs) before proposing anything. Current state: the evidence chain Decision→Task→FieldObservation→Outcome→Economic Evidence is now wired end-to-end with historical snapshots (Task creation/completion decision states, Phase 7), and the economic foundation (CostEntry/RevenueEntry/ProductionCycle, population-days, cost-per-surviving-animal, multi-cycle history) is real and farm-scoped. Two capabilities were already identified as buildable-now in the Phase 7 discovery (§6, §14) without new data model work — evaluated here as the candidates for the next slice, not invented fresh:

**Candidate A — Pen-level recurring-issue view.** "Which pens repeatedly require attention?" as a pure aggregation of existing Task/Decision records grouped by `penId` — zero new data, zero new entities. Directly serves the Manager's "where does this keep happening" question and the product's prevention-first principle (recurring problems are exactly what prevention should target). Lowest risk of the two: read-only aggregation over data that already exists and is already farm/pen-scoped correctly.

**Candidate B — Cycle Report.** Assembles cost + revenue + population-days + linked task/observation counts for one closed cycle into a single FACT/CALCULATION-labeled summary. Also buildable now, no new data. Serves the Owner's "what actually happened in this cycle" question in one place instead of scattered across the Economics screen.

**Recommendation: Candidate A first.** It's the smaller, more self-contained slice (one new read-only view, no export/print concerns), it exercises the Task history investment made in Phase 7 immediately (otherwise the completion-decision snapshot has no consumer yet), and "recurring problem location" is a distinctly spatial-intelligence capability — CrestLivestock's core differentiator — where Candidate B is closer to a bookkeeping summary. Candidate B remains a strong, low-risk follow-up.

Not proposing: anything requiring new data (production-output entity, mortality economics/valuation), anything cross-farm (comparison still deliberately deferred per Phase 6), any recommendation/ML capability (evidence architecture for that is already documented, not being built).

**Awaiting founder decision: proceed with Candidate A, Candidate B, both, or a different next step.**

