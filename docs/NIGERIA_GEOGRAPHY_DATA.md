# Nigeria Geography Reference Data

`src/domain/administrative-geography.ts` embeds a static, versioned copy of Nigeria's
administrative hierarchy: 36 states + the Federal Capital Territory, and all 774 Local Government
Areas (LGAs), one list per state.

## Why static, not a live API

There is no single official machine-readable dataset published by Nigeria's National Bureau of
Statistics (NBS) or INEC for this data (confirmed by web search on 2026-09-15 — NBS publishes the
administrative structure in prose/PDF form, not as a JSON/API endpoint). Consistent with this
project's existing pattern (`regionsForCountry`/`seededCountries` are already static reference
data, not a live call), the LGA list is embedded at build time rather than fetched from a
third-party API at runtime. This avoids taking a runtime dependency on an unauthenticated
third-party service for data that essentially never changes.

## Source

- **States list**: unchanged from the pre-existing `nigerianStates` array — the standard 36+FCT
  federal administrative list.
- **LGA list**: retrieved 2026-09-15 from
  [`xosasx/nigerian-local-government-areas`](https://github.com/xosasx/nigerian-local-government-areas)
  (`lgas.json`, MIT-licensed public GitHub dataset; includes Wikidata identifiers per LGA, which
  are themselves sourced from Nigeria's federal administrative structure as documented on
  [Wikipedia: Local government areas of Nigeria](https://en.wikipedia.org/wiki/Local_government_areas_of_Nigeria)).
  This is the same category of "well-formed open compilation" the retrieval turned up in search —
  no single authoritative NBS/INEC JSON file exists to retrieve directly.

## Verification performed before embedding

- Total row count: exactly **774**.
- State count: exactly **37** (36 states + FCT), and every key matches the existing
  `nigerianStates` spelling exactly (byte-for-byte) — no state name mismatch.
- Cross-checked per-state LGA counts against well-known figures: Kano (largest) = 44, Bayelsa
  (smallest) = 8, FCT (area councils, not LGAs in the strict sense but conventionally listed
  alongside them) = 6 — all match publicly known figures.

## Normalization decisions

- One data-entry anomaly was found and corrected: `"kumbotso"` (lowercase) in Kano State was
  corrected to `"Kumbotso"` to match the capitalization convention used everywhere else in the
  dataset. No other name changes were made.
- LGA names are stored exactly as returned by the source, including slash-separated compound names
  (e.g. `"Ogba/Egbema/Ndoni"`, `"Irepodun/Ifelodun"`) and apostrophes (e.g. `"Jama'are"`,
  `"Qua'an Pan"`) — these are real, commonly-used LGA names, not a coding artifact.
- Each state's LGA list is sorted alphabetically for predictable dropdown ordering.
- Latitude/longitude and Wikidata identifiers present in the source dataset were **not** imported —
  this reference data only powers name-based State→LGA selection, not point coordinates. A farm's
  actual location continues to come from the location picker (manual entry, browser geolocation, or
  the map picker), never from this reference table.

## What this does and does not change

- `farms.admin_district` (migration 015) remains a plain optional text column in the database.
  Adding this LGA list only changes what the **Nigeria** location form renders (a real `<select>`
  filtered by state instead of a free-text `<datalist>`); it does not restrict what can be stored,
  and does not affect any other country's free-text region/district entry.
- If a user's LGA is renamed, merged, or split by the Nigerian government in the future, this
  static list will not reflect that automatically — it should be refreshed the same way it was
  built (re-pull and re-verify from a current source), not hand-edited piecemeal.
