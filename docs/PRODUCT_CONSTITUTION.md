# Crest Livestock Product Constitution

Adopted 2026-09-13, at the start of the multi-species/multi-farm product vision expansion. This
document is normative: implementation, terminology and UX decisions must follow it. Where existing
prose documentation conflicts with actual repository behavior, the repository is authoritative (see
`docs/CURRENT_STATE.md`'s evidence rule); where existing prose conflicts with *this* document, this
document wins going forward, and the older doc should be corrected rather than followed.

1. **Crest Livestock is MULTI-SPECIES, not poultry-only.** Poultry is the first deeply-supported
   species, not the ceiling of the architecture. Any schema, form or workflow that only makes sense
   for chickens must be generalized or made species-configurable, not copied per species.
2. **One organization can operate multiple farms/sites.** The organization-to-farm relationship is
   one-to-many today (`docs/DOMAIN_MODEL.md`); the product experience must make managing many farms
   from one organization easy, not merely possible.
3. **Farms may exist across different states, LGAs, regions and countries.** Farm geographic
   identity is not assumed to be a single country or a single administrative scheme.
4. **A single farm can manage multiple livestock species.** Species lives at the pen/zone/production
   level, not the farm level; a farm is not "a poultry farm," it is a farm that currently keeps
   poultry (and may also keep goats).
5. **Species selection should influence terminology, forms, workflows, monitoring and analytics**
   through a shared configuration layer (`docs/MULTI_SPECIES_ARCHITECTURE.md`), never through
   per-species forks of the application.
6. **Manual workflows remain useful without sensors.** Every core operation (create farm, create
   area, create group, record population, record mortality, physical count, health observation,
   tasks, cycles, economics, photos, basic mapping, basic reports) must work for a farm with zero
   connected devices.
7. **Sensors add automation and intelligence; they are not required to use the core product.**
8. **Poor connectivity should reduce automation, not make the entire farm unusable.** A farm that
   loses signal should degrade to manual/assisted operation, not stop functioning.
9. **Farms should progressively enrich their spatial profile rather than being forced to map
   everything during initial onboarding.** Precise location and boundary mapping are always
   deferrable.
10. **Farm global coordinates and internal local coordinates are different systems and must never
    be mixed.** WGS84 farm/geo-feature coordinates (`srid=4326`, see `docs/SPATIAL_ARCHITECTURE.md`)
    answer "where on Earth"; pen-local coordinates (`docs/PEN_CAPTURE_STORAGE.md`,
    `sensor_placements`) answer "where inside this pen," and are never interchangeable or silently
    converted.
11. **Photos support spatial understanding but do not replace structured spatial data.** A reference
    photo is evidence and context, not a substitute for a coordinate, a boundary or a ledger entry.
12. **Automated detection creates observations, estimates or alerts; it must not silently rewrite
    official farm evidence.** The population ledger, physical counts and confirmed mortality records
    are only ever written by an explicit human or an explicit human-approved action.
13. **Potential mortality/abnormal behaviour must require human verification before becoming
    authoritative livestock evidence.** See `docs/ANIMAL_INTELLIGENCE_ARCHITECTURE.md` for the
    detected → acknowledged → verified/rejected → resolved lifecycle.
14. **Behaviour and monitoring rules must be species/context aware.** A threshold that makes sense
    for broiler chickens does not automatically make sense for goats.
15. **Crest Livestock must remain understandable to ordinary farmers and workers.** If a screen
    requires GIS, IoT or database literacy to use, it has failed this principle.
16. **Technical concepts should be hidden behind simple language.** "Geometry," "spatial reference,"
    "sensor channel," "telemetry," "coordinate frame," "PostGIS" and "feature type" are backend/admin
    vocabulary, never farmer-facing vocabulary. See the terminology table in
    `docs/MULTI_SPECIES_ARCHITECTURE.md`.
17. **The product should support progressive automation: manual → assisted → automated.** A farm's
    automation level is a capability fact about that farm, not a gate that locks out manual use.
18. **External data tools such as Survey123 and Crest Track should integrate instead of requiring
    replacement.** Crest Livestock is a hub, not a demand that every field tool be abandoned.
19. **Data provenance/source should be preserved.** Every important record should be traceable to
    where it came from (manual entry, Crest sensor, camera/vision, Survey123, Crest Track, import,
    API, system-generated) — see `docs/DOMAIN_MODEL.md`'s provenance section.
20. **Marketplace and commerce should extend existing farm production records instead of becoming an
    unrelated generic marketplace.** A listing should be able to originate from a production
    group/cycle/animal the farm already manages ("Sell this"), not be typed from scratch as if the
    farm's own records didn't exist.
21. **Exact farm operational locations should remain private by default.** Public-facing surfaces
    (marketplace discovery, portfolio summaries shown to unauthorized viewers) show approximate
    location (LGA/state/radius), never the precise farm/pen coordinate, unless the owner explicitly
    publishes more.
22. **Farmers should be able to start small and grow into richer mapping, automation, sensors,
    integrations and commerce.** No phase of the roadmap should require an earlier phase to be
    fully built out first; a one-pen manual goat farm and a ten-farm sensor-equipped poultry
    conglomerate are both first-class users of the same product.

## How to use this document

- New features are checked against these 22 principles before being built, not after.
- When a principle and an old convenience (e.g., "chickens are the only species, so hardcode it")
  conflict, the principle wins and the convenience is refactored.
- This document does not itself grant any feature "done" status. See
  `docs/SONNET_PRODUCT_VISION_EXPANSION_HANDOFF.md` for the honest WORKING /
  PARTIALLY WORKING / ARCHITECTURE READY / EXPERIMENTAL / NOT IMPLEMENTED classification of every
  phase in the vision.
