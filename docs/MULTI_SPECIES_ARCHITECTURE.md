# Multi-species architecture

Status: **WORKING** for the species listed below; **ARCHITECTURE READY** for adding further species.

## Model

`src/domain/species.ts` defines a `SpeciesProfile` per species: `key`, farmer-facing `label`,
`groupLabel`, `individualLabel`, `areaLabel`, `supportsIndividualTracking`, `productionEvents`,
`healthEvents`, `measurements`, `marketProducts`, `recommendedSensors`, and a `behaviour` block
that is explicitly marked `validation: "NOT_VALIDATED"` and `automaticMortality: false` for every
profile — no species currently ships a scientifically validated behaviour model.

`resolveSpeciesProfile(species)` matches a free-text species string against `key`/`aliases` and
falls back to a generic profile rather than throwing, so an unrecognised species string never
blocks a farm from being created — it just gets generic terminology.

There is no per-species branching (`if species === "chicken"`) scattered through forms; area
labels, group/individual labels, and which products a species may list on the marketplace all
read from the profile.

**Terminology-leak correction (post `docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md` Medium Finding
M1):** the domain layer above was always correctly config-driven, but several UI surfaces
hardcoded the literal word "Pen"/"pen" instead of reading `areaLabel`, so a goat/cattle/rabbit
farmer could still see poultry-shaped copy in places. Fixed in this pass (now read from
`resolveSpeciesProfile(...).areaLabel`): `pen-view.tsx` (already correct pre-audit), the zone-level
pen/area listing heading and "Create area"/"No areas yet" copy in `src/app/[[...path]]/page.tsx`
(species-aware only when a farm has exactly one declared `livestock_species`; falls back to the
generic "Pen" term for farms with none/multiple declared, rather than guessing), and
`capture-gallery.tsx`'s "{areaLabel} photographs" heading (now takes an `areaLabel` prop from
`PenView`). **Deliberately left unfixed in this pass** (documented, not silently dropped): the
pre-species-selection "Create pen"/"Save pen" button in `record-form.tsx` (species isn't known yet
at that step — the form collects species and the area name together), the generic multi-location
"Pen (optional)" dropdown label used by task/product/economics/cycle/sensor forms that can span
multiple species within one zone, and `pen-viewer.tsx`'s "Local pen layout" heading. All three are
asserted by name in multiple Playwright specs; making them fully dynamic would require either
client-side species-aware relabeling as the user types (not implemented) or a broader per-zone
single-species assumption this pass did not want to bake in without product sign-off. See
`docs/POST_AUDIT_CORRECTIONS_HANDOFF.md` for the full list and reasoning.

## Species currently supported

- `poultry` — Flock / Bird / House (aliases: chicken, broiler, layer, turkey, duck, quail; group-only, no individual tracking)
- `goat` — Herd / Goat / Paddock
- `sheep` — Flock / Sheep / Paddock
- `cattle` — Herd / Animal / Pasture (aliases: cow, bull, calf)
- `pig` — Herd / Pig / Pen (aliases: swine, hog, sow, boar)
- `rabbit` — Herd / Rabbit / Hutch

Plus a generic fallback profile (`other` — Group / Animal / Area) used for any unrecognised
species string, so the architecture is not limited to this list.

Each carries species-appropriate `productionEvents` (e.g. poultry: placement, egg_collection;
goat/cattle: kidding/calving, weaning, breeding) and `healthEvents`.

## Where species drives behaviour today

- Area (pen) creation stores `species` per management area; groups, individual animals, and
  automated observations are all constrained by trigger to match their area's species
  (`validate_animal_registry`, `validate_group_species`, `validate_automated_observation` in
  migration `017_animals_and_automated_observations.sql`).
- `individualLabel`/`supportsIndividualTracking` gate whether individual-animal registration is
  offered for an area (poultry: group-only; goat/cattle: individual supported).
- `marketProducts` restricts which marketplace listing categories a species may use
  (`MarketplaceService.create` rejects a category not in the profile).

## Honesty notes

- No species has a validated behaviour/health model; `behaviour.validation` is `NOT_VALIDATED`
  everywhere and the UI must not claim otherwise.
- Extending to a new species is a data change in `species.ts`, not a new module — but each new
  species should get its own tests for area/group/individual/marketplace gating before being
  advertised as supported.
