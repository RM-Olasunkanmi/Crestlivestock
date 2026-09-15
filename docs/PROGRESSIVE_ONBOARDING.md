# Progressive onboarding

Status: **WORKING** for the collapsed flow below, now with a visual step indicator and a real
Nigeria state→LGA picker. The seven-step wizard described in the product vision brief is
implemented as a single guided form presented in five visually distinct, numbered sections (not
seven separate screens/pages).

## What exists (`src/app/setup/setup-form.tsx`, `src/app/farm-location-fields.tsx`, `src/app/farm-point-form.tsx`, `src/app/map-picker.tsx`)

One form collects, in order, each behind a numbered `<section>` with a progress list ("1 Farm ·
2 Location · 3 Livestock · 4 Areas · 5 Automation") at the top that fills in as sections become
relevant:

1. Farm/site name.
2. Location — country, state/region, LGA/district, locality — all **optional**. Nigeria now gets a
   real, seeded **state → LGA** cascade: choosing a state renders that state's real LGA list in a
   dependent `<select>` (774 LGAs total across 36 states + FCT — see
   `docs/NIGERIA_GEOGRAPHY_DATA.md` for source/provenance). Switching state resets the LGA choice
   so a mismatched state/LGA pair can never be submitted. Every other country still falls back to
   free-text region/district entry, so the app is not hardcoded to Nigeria. The hint text
   explicitly says location and boundaries can be completed later.
2. Species — multi-select checkboxes from `speciesProfiles`, plus a free-text "Other livestock"
   field. Selecting a species adds a starting management area (named with the species'
   `areaLabel`, e.g. "House 1", "Paddock 1") with an editable name and starting quantity. Leaving
   this empty is allowed — species can be added after setup.
3. Sensors — a plain three-option question ("Not now" / "Set up later" / "Yes, connect after
   setup") with copy stating explicitly that the choice does not activate automation and the farm
   stays fully usable manually.

Submitting creates the farm, its administrative geography (if given), one management area per
selected species, and an opening population record per area with a positive starting quantity
(zero means "no opening record yet," not a false zero count).

Precise point location is a **separate** step (`FarmPointForm`, reachable after setup) offering
three choices: **Use my location** (browser geolocation, device accuracy shown, never claimed as
survey-grade), **Pick on map** (`MapPicker`: search a place via OpenStreetMap Nominatim, then tap
or drag a pin — see below), or **Enter manually** (lat/long, now tucked behind a "Technical
details" disclosure since farmers should rarely need it). No screen exposes wording like "create
point geometry" — everything is farmer-facing language.

### Map picker (`src/app/map-picker.tsx`)

**WORKING.** Built on `leaflet` + `react-leaflet` (MIT, no API key) with OpenStreetMap tiles and
the free Nominatim search API. The picker never persists anything itself — it only emits a
confirmed `{lat, lng}` back to `FarmPointForm`, which reuses the exact same save path as the other
two location methods. Loaded via `next/dynamic` with `ssr:false` so the map/geocoding bundle never
ships on pages that don't use it. Covered by
`tests/e2e/onboarding.spec.ts` ("map picker: dropping a pin fills the location fields...").

Known limitation: Nominatim's public endpoint is rate-limited and has no uptime guarantee; this is
acceptable for a farmer manually placing one pin occasionally, but would need a paid geocoding
provider before any bulk/automated use.

## What is NOT implemented

- Individual per-page steps (Step 1 of 7 as separate URLs/screens) — the current implementation is
  one page with numbered progressive sections and a visual progress indicator, which satisfies
  "guided, not a form dump" but is not literally paginated. **WORKING as a single-page stepper**,
  not a literal multi-screen wizard.
- Individual-animal setup during onboarding (only group/area starting quantities are collected at
  setup; individual animal registration is a separate later flow). **NOT IMPLEMENTED at
  onboarding time** (individual registration itself is implemented elsewhere — see
  `docs/MULTI_SPECIES_ARCHITECTURE.md`).

## Persistence

Location, species, and starting areas all persist through `farmProfileAction` /
`FarmService`/`LivestockService` and are covered by
`tests/expansion-database.test.ts` (multi-species/location persistence) and
`tests/database.test.ts` (administrative geography optional and persists when provided).
