# Farmer Experience Overhaul Handoff

A 35-phase brief (plus a separate Resend/OTP/invitations/billing addendum) asked for a full
product-experience redesign: navigation, dashboard, onboarding, Nigeria geography, map picker,
farm map UX, sensor onboarding/API, Survey123 live integration, marketplace redesign, external
market connectors, animations, branding, and transactional email/team/billing. That is realistically
several weeks of work. Rather than attempt all of it shallowly in one session — which this repo's
own "honesty rules" explicitly forbid — the user was asked to scope this session, and chose
**"Top UX priorities only"**: the first six items of the brief's own priority list. This document
honestly reports what that scope covered and what remains untouched.

## Session Scope (as chosen by the user)

Navigation, dashboard, onboarding presentation, Nigeria State→LGA picker, map location picker, and
a terminology sweep. Explicitly **out of scope this session**: marketplace visual redesign,
sensor onboarding wizard/device API, Survey123 live wiring, external market connectors,
animations/polish beyond what these six areas needed, hosted Render deployment/testing, and the
entire Resend/OTP/organization-invitations/billing-seats addendum.

## Starting State

Commit `a9987ec` on `main`, working tree clean, 177 unit/integration tests passed (5 skipped), 11
local Playwright journeys passing, `npm audit` clean. Navigation was a flat hardcoded `<nav>` in
`src/app/layout.tsx` with no mobile drawer. The dashboard (`src/app/[[...path]]/page.tsx`) already
used only real queries but presented them as a flat stack of panels rather than a
needs-attention-first hierarchy. Onboarding (`src/app/setup/setup-form.tsx`) was a single
unstructured form. Nigeria had all 36 states + FCT seeded but **zero** LGAs (`lgasByState` was an
empty object, documented as pending). No map/geocoding library existed in the project at all.

## 1. Navigation — WORKING

`src/app/layout.tsx` now composes a small client component, `src/app/nav.tsx` (`PrimaryNav`),
instead of a flat list. Links are grouped into farmer-mental-model primary items (**Home, Tasks,
Money, Market, Production**, plus **Monitoring** only for roles with `sensor.manage`) and a
**More** drawer (Organizations, Team) for org-admin roles only, reusing the existing
`roleHasCapability` capability checks — no new authorization logic was added. Mobile gets a fixed
bottom nav bar (thumb-reachable, ≤680px) in addition to the same drawer; desktop keeps a header row.
The current organization's name now shows next to the brand (via the already-existing
`listMemberships` call, one extra lookup, no new query added). "A Spatial Crest product" was moved
out of the header into the footer, matching the brief's brand-placement instruction — Crest
Livestock is the only in-product headline brand now.

## 2. Dashboard — WORKING

Same data as before (`FarmProfileService.portfolio()`, `TaskService.summary()`, `service.farms()`
— no new queries invented), re-hierarchized into **Needs attention** (overdue tasks, overdue/blocked
farm tasks, urgent observations — only rendered when portfolio data exists and only lists items with
a real nonzero count), **Livestock snapshot** (expected animals, active cycles, species reared,
totalled from the existing per-farm portfolio rows), **Today** (the pre-existing task metrics/recent
observations panel, relabeled), and the existing farms grid/create-farm form. Every number is
directly traceable to an existing service call; nothing is fabricated, and sections that would be
empty for a brand-new organization simply don't render (verified visually on a fresh signup: only
"Operations at a glance," "Today," "Farms 0," and "Create farm" show, since portfolio is empty for a
farm-less org).

## 3. Onboarding presentation — WORKING (single-page stepper, not a literal wizard)

`src/app/setup/setup-form.tsx` keeps its existing single-submission architecture (a deliberate prior
decision, see `docs/PROGRESSIVE_ONBOARDING.md`) but now presents it as five numbered, visually
distinct `<section>`s (Farm → Location → Livestock → Areas → Automation) under a progress list that
fills in as sections become relevant. A pre-existing, unrelated layout bug was also fixed while
touching this screen: the livestock checkbox list (`speciesProfiles.map(...)`) was stacking each
checkbox above its label text instead of beside it (`.record-form label{display:grid}` with no
column split) — now uses a dedicated `.species-checkbox-grid`/`.species-checkbox` layout so each
species reads as a proper checkbox row/card.

## 4. Nigeria State→LGA — WORKING

`src/domain/administrative-geography.ts` now embeds all 774 LGAs across the 36 states + FCT (was
previously an empty placeholder). Source, retrieval date, and normalization decisions (one
lowercase-name correction, alphabetical sort, no lat/long imported) are documented in the new
`docs/NIGERIA_GEOGRAPHY_DATA.md`. `src/app/farm-location-fields.tsx` now renders a real `<select>`
for State and a dependent `<select>` for LGA when the country is Nigeria (disabled until a state is
chosen; switching state resets the LGA choice so a mismatched pair can never be submitted); every
other country is untouched, still free-text region/district. A new unit test suite
(`tests/administrative-geography.test.ts`, 5 tests) asserts the total is exactly 774, every state
has entries, no duplicate names within a state, and `regionsForCountry` behavior is unchanged for
non-Nigeria codes.

## 5. Map location picker — WORKING

New dependency: `leaflet@1.9.4` + `react-leaflet@5` + `@types/leaflet` (MIT-licensed, no API key,
`npm audit` clean). New component `src/app/map-picker.tsx`: search a place via the free
OpenStreetMap Nominatim API, tap or drag a pin, confirm — emits `{lat, lng}` to the caller and
persists nothing itself. `src/app/farm-point-form.tsx` now offers **Use my location** / **Pick on
map** / **Enter manually** (manual entry is tucked behind a "Technical details" disclosure, matching
the brief's "keep coordinates behind technical details" instruction); all three paths converge on
the exact same save action, so no new persistence logic was added. Loaded via
`next/dynamic(..., { ssr:false })` so the map/geocoding bundle never ships to pages that don't use
it. Known limitation: Nominatim's public endpoint is rate-limited with no uptime SLA — acceptable
for one manual pin placement, not for bulk/automated geocoding.

## 6. Terminology sweep — WORKING (no new findings requiring action)

A fresh, broader grep (`GeoJSON|EPSG|telemetry|channel|payload|geometry|tenant`, not limited to the
8 strings the prior cleanup targeted) found no new unguarded farmer-facing jargon. One known jargon
string — the sensor reading form's "Unit (must match channel)" label — was identified and
deliberately left alone because fixing it touches sensor-onboarding UX (explicitly out of scope this
session) and an exact-text Playwright assertion in `tests/e2e/expansion.spec.ts`. Details appended to
`docs/FINAL_TERMINOLOGY_CLEANUP_HANDOFF.md`.

## Design tokens / branding

`src/app/globals.css`'s existing `:root` custom-property system was extended, not replaced: added
`--navy`, `--teal`, `--cream` alongside the existing `--ink/--muted/--accent/--line/--paper/--ground`,
and repointed `--accent`/`--ground` to use the new teal/cream so the palette reads as the brief's
"navy + teal + cream + muted green" mix instead of the previous all-green scheme. A
`prefers-reduced-motion` block disables all transitions/animations for users who request it. Small
CSS-only transitions were added for the nav drawer (slide/fade) and onboarding step sections
(fade-in) — no motion library was added; these are the only two purposeful animations added this
session, well short of the brief's full "Phase — Animation/Motion" list, which was not otherwise
attempted.

## Files Changed

- `src/app/layout.tsx`, `src/app/nav.tsx` (new) — navigation
- `src/app/[[...path]]/page.tsx` — dashboard re-hierarchy
- `src/app/setup/setup-form.tsx` — onboarding step presentation + checkbox layout fix
- `src/app/farm-location-fields.tsx` — Nigeria state/LGA selects
- `src/app/farm-point-form.tsx`, `src/app/map-picker.tsx` (new) — map picker
- `src/domain/administrative-geography.ts` — 774-LGA dataset
- `src/app/globals.css` — tokens, nav/drawer/bottom-nav, onboarding steps, map picker, species
  checkbox grid, attention-list, reduced-motion
- `docs/NIGERIA_GEOGRAPHY_DATA.md` (new), `docs/PROGRESSIVE_ONBOARDING.md`,
  `docs/FINAL_TERMINOLOGY_CLEANUP_HANDOFF.md` (appended)
- `tests/administrative-geography.test.ts` (new), `tests/e2e/onboarding.spec.ts` (new),
  `tests/e2e/population.spec.ts` (updated nav label), `playwright.config.ts` (new project)

## Dependencies Added

| Package | Version | License | Reason | Risk |
|---|---|---|---|---|
| `leaflet` | 1.9.4 (exact) | BSD-2-Clause | Map rendering for the location picker | Low — mature, widely used, no telemetry/network calls beyond the tile/geocode requests the feature itself needs |
| `react-leaflet` | 5.x | MIT | React bindings for Leaflet, native React 19 support | Low — thin wrapper, actively maintained |
| `@types/leaflet` | 1.9.20 | MIT | Type definitions (dev-time only) | None |

`npm audit`: 0 vulnerabilities before and after.

## Tests Before/After

- Unit/integration: **177 passed / 5 skipped → 182 passed / 5 skipped** (5 new tests, all in
  `tests/administrative-geography.test.ts`; zero regressions).
- Local Playwright: **11 passed → 13 passed** (2 new: Nigeria state→LGA cascade,
  map-picker pin-drop-and-confirm). One pre-existing spec (`tests/e2e/population.spec.ts`) had one
  nav-label assertion updated ("Farms" → "Home") to match the renamed navigation; no test coverage
  was removed or weakened.
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm audit`: all clean.
- A clean `.next` rebuild was required mid-session after a stale build manifest (from repeated
  manual `next start` restarts during ad-hoc visual verification, not from the code changes
  themselves) caused transient 404/500s on static chunks; this is a build-cache artifact of manual
  testing, not a defect in the shipped code — confirmed by two subsequent full clean-rebuild-and-test
  runs both passing without incident.

## Manual Verification Performed

Screenshots were captured at 375px and 1440px via a throwaway Playwright script (not committed)
against the local dev/e2e server: dashboard (mobile + desktop), mobile nav drawer open state, and
onboarding form (empty + with Nigeria/Lagos selected). All rendered with the intended navy/teal/cream
palette, correct nav grouping, and correct progressive-disclosure behavior for a farm-less
organization. The livestock checkbox layout bug (see above) was caught this way and fixed.

## Known Bugs

None found in the shipped code. (The stale-build-manifest 404/500s described above were a symptom
of leftover background `next start` processes from manual testing, not a code defect — reproduced
and resolved by a clean rebuild with no other server instance holding the port.)

## Architecture Ready / Not Implemented (unchanged from before this session unless noted)

Everything the brief asked for outside the six chosen areas remains exactly as documented in
`docs/SONNET_PRODUCT_VISION_EXPANSION_HANDOFF.md` and related docs — **not implemented or not
attempted this session**: marketplace visual/card/detail redesign, sell-flow UI polish, nearby-market
radius search, external market connectors, sensor onboarding wizard, sensor device API
(register/readings/events/heartbeat contract), real device ingestion verification, Survey123 live
ArcGIS connection, Crest Track, farm-boundary map editor beyond the existing SVG overview, and the
entire Resend/OTP/organization-invitations/billing-seats addendum (registration still has no email
verification step; team invitations and seat entitlements do not exist).

## UX Findings Worth Flagging

- The pre-existing "Unit (must match channel)" sensor-form label is real farmer-facing jargon that
  should be fixed alongside the (not-yet-attempted) sensor onboarding wizard work.
- The dashboard's richer sections (Needs attention, Livestock snapshot, Organization portfolio) only
  render for roles with `hierarchy.write` (owner/manager) — field workers and viewers still see only
  the plain farms list + Today panel. This is honest (no data to show them yet at the portfolio
  level) but is exactly the "progressive disclosure per role" gap the product-vision audit already
  flagged as unverified; still unverified end-to-end after this session.

## Exact Next Task

Per the brief's own priority order, the next highest-value items are: (7) marketplace visual
redesign, (8) sell-from-production UX, (9) sensor onboarding wizard, (10) sensor device API. Given
this session's onboarding/geography work, a reasonable alternative next task is finishing the
Nigeria/location work's loose end — wiring the map picker into the farm-boundary/paddock editor
(`src/app/farms/[id]/map/page.tsx`), which currently still only accepts a single point via
`FarmPointForm`, not boundary shapes — before moving to marketplace or sensors.

## Handoff Path

This file: `docs/SONNET_FARMER_EXPERIENCE_OVERHAUL_HANDOFF.md`.
