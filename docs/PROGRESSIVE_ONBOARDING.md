# Progressive onboarding

Status: **WORKING** for the collapsed flow below; the seven-step wizard described in the product
vision brief is implemented as a single guided form, not seven separate screens.

## What exists (`src/app/setup/setup-form.tsx`, `src/app/farm-location-fields.tsx`, `src/app/farm-point-form.tsx`)

One form collects, in order:

1. Farm/site name.
2. Location — country, state/region, LGA/district, locality — all **optional**. Nigeria gets a
   seeded **state** list (36 states + FCT, from `src/domain/administrative-geography.ts`). LGA
   (Local Government Area) selection is **not** seeded — `lgasByState` in that module is
   deliberately empty pending a verified 774-LGA dataset, so LGA/district entry is free text for
   every country, Nigeria included (this was previously miscaptioned here as a seeded LGA list;
   corrected per `docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md` Medium Finding M3). Every other country
   falls back to free-text region entry too, so the app is not hardcoded to Nigeria. The hint text
   explicitly says location and boundaries can be completed later ("Map Farm Later").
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
"Use My Location" (browser geolocation, device accuracy shown, never claimed as survey-grade),
"Enter Location Manually" (lat/long), or doing nothing yet. No screen exposes wording like
"create point geometry" — everything is farmer-facing language.

## What is NOT implemented

- **Drop Pin on Map** during onboarding — the map-based point picker does not exist yet; only
  "Use My Location" and manual lat/long entry are available. **NOT IMPLEMENTED.**
- A literal multi-screen step-by-step wizard (Step 1 of 7, etc.) — the current implementation is
  one page with progressive sections, which satisfies "don't force advanced features first" but
  is not visually a stepper. **PARTIALLY WORKING** relative to the brief's exact UX description.
- Individual-animal setup during onboarding (only group/area starting quantities are collected at
  setup; individual animal registration is a separate later flow). **NOT IMPLEMENTED at
  onboarding time** (individual registration itself is implemented elsewhere — see
  `docs/MULTI_SPECIES_ARCHITECTURE.md`).

## Persistence

Location, species, and starting areas all persist through `farmProfileAction` /
`FarmService`/`LivestockService` and are covered by
`tests/expansion-database.test.ts` (multi-species/location persistence) and
`tests/database.test.ts` (administrative geography optional and persists when provided).
