# Final Terminology Cleanup Handoff

This document records the final narrow terminology cleanup described in
`docs/POST_AUDIT_PUSH_HANDOFF.md`'s "Three Deferred 'Pen' UI Locations" and "Farmer-Facing Jargon
Review" sections, ahead of hosted product testing. No features were added, no architecture was
redesigned, and no marketplace/security/sensor/integration logic was touched.

## Starting State

Working tree: clean. `main` was up to date with `origin/main` at `a9c6019` before this pass (`git
pull --ff-only` reported "Already up to date").

## Local Layout Terminology

`src/app/pens/[id]/location/pen-viewer.tsx`'s `<h2>` heading no longer hardcodes "Local pen
layout". `PenViewer` now accepts an optional `areaLabel` prop (default `"Pen"` for backward
compatibility) and renders `Local {areaLabel.toLowerCase()} layout`. The caller,
`src/app/pens/[id]/location/page.tsx`, resolves `areaLabel` via the existing
`resolveSpeciesProfile(pen.pen.species).areaLabel` (no new species-resolution logic, no hardcoded
per-species conditionals) and passes it through. A poultry pen now renders "Local house layout"; a
goat/sheep pen renders "Local paddock layout"; cattle renders "Local pasture layout"; pig renders
"Local pen layout" (pig's own configured area label is "Pen", so this is correct, not a leftover);
rabbit renders "Local hutch layout"; unmatched/generic species render "Local area layout". The
"No measured pen layout recorded" empty state and the layout-recording panel's copy were updated
the same way for consistency.

## Save Layout Wording

The "Save pen layout" button (`page.tsx`'s layout-recording `ProductForm`) now reads
`Save {areaLabel.toLowerCase()} layout` (e.g. "Save house layout", "Save paddock layout"), and the
layout form's default "Local coordinate reference label" value changed from the hardcoded
`"Pen local metres"` to `` `${areaLabel} local metres` `` for the same reason — both driven by the
one `areaLabel` resolution, not duplicated logic.

## Multi-Species Location Label

`"Pen (optional)"` was changed to `"Location (optional)"` in both:
- `src/app/product-form.tsx` (`LocationFields`, shared by every `ProductForm` consumer: cycles,
  economics, environment/sensor registration, etc.)
- `src/app/tasks/new/task-form.tsx` (task creation's own pen/location select, plus its "No specific
  pen" placeholder option, changed to "No specific location" for consistency)

No database fields, `pen_id` structures, or routes were touched — this was farmer-facing `<label>`/
`aria-label` copy only, matching the audit's stated reason: these selectors can list areas across
multiple species at once, so no single species-specific label is correct.

## Generic Area Creation Terminology

`src/app/record-form.tsx`'s shared submit-button wording (`` `Save ${kind}` ``) now special-cases
`kind === "pen"` to render "Save area" instead of "Save pen"; "farm"/"zone"/"event"/"count" wording
is unchanged (those already had non-generic labels or were out of scope). No literal "Create pen"
string existed in `record-form.tsx` to change — the file's only generic pen-related wording was this
one button label, which is now fixed. (A separate, already species-aware "Create {area label}"
heading in `src/app/[[...path]]/page.tsx`, which only falls back to generic "Pen" for zones with no
single declared species, was left untouched — it is a different file, already handles the species-
known case correctly, and was not named in the cleanup scope.)

## Farmer-Facing Geography Errors

In `src/app/product-actions.ts`'s `recordGeographyAction`:
- `'Supply a GeoJSON geometry under 100 KB'` → `'Add a valid mapped boundary under 100 KB.'`
- `'Geometry must be valid GeoJSON JSON'` → `'The mapped boundary could not be read. Please check
  the data and try again.'`

No validation logic, size limit, or accepted input format changed — only the two farmer-visible
error strings. The pre-existing `<details><summary>Technical details</summary>` disclosure on the
farm map page (`src/app/farms/[id]/map/page.tsx`) that mentions "GeoJSON geometry" and "EPSG:4326"
was deliberately left as-is: it is progressive disclosure behind a technical-details toggle, not
farmer-facing by default, and out of this cleanup's scope.

## Sensor Language Cleanup

`src/app/environment/page.tsx`'s empty state changed from "No sensors registered. Register a real
device and configure its measurement channels." to "No sensors registered. Register a real device
and configure its sensor reading types." — aligning with the "reading type" terminology already used
on the device detail page (`src/app/environment/[id]/page.tsx`, e.g. "Add reading type", "Configure
a sensor reading type").

## Files Changed

- `src/app/pens/[id]/location/pen-viewer.tsx`
- `src/app/pens/[id]/location/page.tsx`
- `src/app/product-form.tsx`
- `src/app/tasks/new/task-form.tsx`
- `src/app/record-form.tsx`
- `src/app/product-actions.ts`
- `src/app/environment/page.tsx`

## Tests Updated

- `tests/e2e/auth.spec.ts` — "Save pen" → "Save area" (2 occurrences)
- `tests/e2e/tasks.spec.ts` — "Save pen" → "Save area"; "Pen (optional)" → "Location (optional)";
  added a new poultry-species assertion (see below)
- `tests/e2e/restart.spec.ts` — "Save pen" → "Save area"
- `tests/e2e/population.spec.ts` — "Save pen" → "Save area"
- `tests/e2e/spatial.spec.ts` — "Save pen" → "Save area"; "Save pen layout" → "Save paddock layout";
  "Local pen layout" heading → "Local paddock layout"; "Pen (optional)" → "Location (optional)"
  (this spec's pen is species "Goat")
- `tests/e2e/expansion.spec.ts` — same set of changes as spatial.spec.ts (also species "Goat"),
  plus 3 occurrences of "Pen (optional)" → "Location (optional)" for the cycles/economics/
  environment forms
- `tests/e2e-staging/golden.spec.ts` — "Save pen" → "Save area"; "Save pen layout" → "Save paddock
  layout" (species "Goat"); 4 occurrences of "Pen (optional)" → "Location (optional)"; also fixed a
  pre-existing stale string unrelated to this pass's UI changes — "Add measurement channel" →
  "Add reading type" — which had never been updated in this staging-only spec when the device page
  copy was fixed in an earlier pass (`6d215cf`); this staging spec is not part of the local
  `npm run test:e2e` baseline, so the earlier pass's local-suite green run did not catch it

No selector was weakened (`.first()`/`.nth()` was not introduced anywhere); all changes are exact
`getByRole`/`getByLabel` string updates or straightforward accessible-name substitutions.

## Test Results

`npm test` (vitest): **177 passed, 5 skipped** (19 test files passed, 1 skipped) — matches the
documented baseline exactly.

## Playwright Results

`npm run test:e2e`: **11 passed, 0 failed** — matches the documented baseline exactly. Includes a
new assertion (added to the existing `tasks.spec.ts` journey, no new spec file/project needed)
confirming a poultry-species pen's location page renders "Local house layout" / "Save house
layout", alongside the pre-existing goat-species coverage in `spatial.spec.ts` and
`expansion.spec.ts` ("Local paddock layout" / "Save paddock layout"). This satisfies the requirement
to verify the species-aware heading for at least one poultry and one non-poultry species without
adding a redundant new test file.

## Build/Lint/Typecheck

- `npm run typecheck` — clean, no errors.
- `npm run lint` — clean, no errors/warnings.
- `npm run build` — clean; Next.js 16.3.5 (Turbopack) compiled successfully, all 27 routes
  generated.

## npm Audit

`npm audit` — **0 vulnerabilities**.

## Remaining Known Terminology Tradeoffs

- The `[[...path]]/page.tsx` zone page's "Create {area label}" heading still falls back to the
  generic word "Pen" for zones whose farm has no single declared species (multi-species or
  species-not-yet-set farms) — this is pre-existing, already-documented, intentional behavior (see
  `docs/POST_AUDIT_PUSH_HANDOFF.md`), not a regression, and was not part of this cleanup's named
  scope.
- The farm map page's GeoJSON/EPSG technical detail remains behind a `<details><summary>Technical
  details</summary>` disclosure — acceptable progressive disclosure, left unchanged.
- No other farmer-facing jargon leaks were found in a full-tree, case-sensitive search for the 8
  strings listed in the cleanup brief.

## Follow-up Sweep (Farmer-Experience Overhaul session, 2026-09-15)

A broader grep across `src/app` for `GeoJSON|EPSG|telemetry|channel|payload|geometry|tenant`
(case-insensitive, not limited to the 8 originally-named strings) found no new unguarded jargon:
every remaining match is either internal code (variable/prop names, server action `kind` strings
never shown to a user), a code comment, or the already-accepted GeoJSON/EPSG disclosure on the farm
map page noted above. One user-visible jargon term was identified and deliberately left unchanged
this session — the sensor reading form's "Unit (must match channel)" label — because fixing it
would require also updating `tests/e2e/expansion.spec.ts`'s exact label match, and sensor-onboarding
terminology was out of scope for this session (see
`docs/SONNET_FARMER_EXPERIENCE_OVERHAUL_HANDOFF.md`). Tracked as a known remaining item, not missed.

## Ready for Hosted Product Testing

All verification commands (unit/integration, Playwright, typecheck, lint, build, npm audit) pass at
or above the documented baseline. The three previously deferred "Pen" UI decisions and the two
residual farmer-facing jargon strings identified in `docs/POST_AUDIT_PUSH_HANDOFF.md` are now
closed. No unrelated architecture, marketplace, security, sensor, or integration logic was touched.
