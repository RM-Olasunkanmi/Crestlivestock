# Marketplace overhaul handoff

Session: 2026-09-15. Base commit: `da7bb58` (branch `main`, working tree not committed by this
session per instruction — see "Commit policy" at the end). Full narrative in
`docs/SONNET_MARKETPLACE_OVERHAUL_LOG.md`; this document is the honest status report.

## 1. Market home status
**WORKING.** `/marketplace` (`src/app/marketplace/page.tsx`) is now a buyer-only catalogue: search
bar, collapsible filters, category pill row, responsive product grid. No hero banner. Seller
actions moved to a small toolbar (Sell from production / My listings & orders).

## 2. Product card status
**WORKING.** `MarketListingCard` (`src/app/marketplace-listing-card.tsx`): photo placeholder,
title, category/species, price+unit, quantity+location, fulfillment, seller name, availability
badge, View affordance. Never receives more than the public-safe projection.

## 3. Market search status
**WORKING**, real not semantic. `discover_livestock_listings` does an `ILIKE` over
title/description/species (migration `022_marketplace_experience.sql`).

## 4. Category filtering status
**WORKING.** Pills map 1:1 to the real `marketplace_listings.category` check constraint (no
invented categories); server-side `category` filter param added.

## 5. Location filtering status
**WORKING** for country/state/LGA (reuses the existing Nigeria administrative-geography dataset).
District filtering only matches listings that chose district-level public precision — verified by
test.

## 6. Nearby/radius status
**NOT IMPLEMENTED**, documented as such with reasoning in `docs/MARKET_LOCATION_PRIVACY.md`: no
listing carries a coordinate, and there is no buyer location either, so a distance filter would
have to fake one or both ends. The UI shows a disabled "Distance" control with an explanation
rather than omitting the concept or faking it.

## 7. Market map status
**NOT IMPLEMENTED**, same root cause as #6 (nothing privacy-safe to plot).

## 8. Listing detail status
**WORKING.** New route `/marketplace/[id]` (`src/app/marketplace/[id]/page.tsx`), backed by new
`public_listing_detail(id)` SQL function — same public-safe projection as discovery, scoped to one
row.

## 9. Sell-from-production status
**WORKING**, unchanged from before this session except copy polish. `/marketplace/new` still
pre-fills species/expected quantity from the chosen pen/cycle; a farmer never re-types what's
already recorded.

## 10. Listing wizard status
**PARTIALLY WORKING.** Still a single confirm-style form, not the multi-step guided flow (What are
you selling? → Quantity → Price → Photos → ... → Preview → Publish) described in the brief. Scoped
but not built this session — see "Exact next task."

## 11. Image handling status
**NOT IMPLEMENTED.** No photo column, no upload. A species-glyph placeholder renders everywhere a
photo would (card + detail page). Deliberately not faked with stock photography. Needs a real
storage-architecture decision before building (see `docs/MARKET_EXPERIENCE.md`).

## 12. Location privacy status
**WORKING**, and hardened this session: seller org display name is now exposed (it wasn't at all
before — the projection had no seller identity field), while farm/pen/coordinate/locality remain
unreachable through every public read path. Fully documented in `docs/MARKET_LOCATION_PRIVACY.md`
with both a DB test and an end-to-end UI test asserting the seller's real LGA never reaches the
buyer's rendered page.

## 13. My Listings status
**WORKING**, moved to its own route `/marketplace/mine`, grouped by status (Active/Draft/
Withdrawn), separate from buyer browsing.

## 14. Order/enquiry UX status
**WORKING.** Human status labels (Requested/Accepted/Completed/Rejected/Cancelled) instead of raw
enum text; buyer and seller orders both live on `/marketplace/mine`.

## 15. Stock/ledger boundary status
**UNCHANGED, still correctly enforced.** Fulfilling an order never touches `population_events`;
revenue recording is opt-in and explicit (`MarketplaceService.revenue`). Not touched this session
beyond re-verifying it in the new end-to-end test.

## 16. Multi-species market status
**WORKING.** Verified via the poultry/goat/cattle `marketProducts` profiles
(`src/domain/species.ts`) already driving category options; the end-to-end test exercises a goat
listing specifically (not a poultry/"flock" assumption).

## 17. Mobile market UX status
**WORKING**, verified via a dedicated `marketplace-mobile` Playwright project (375px) running the
full sell→publish→discover→order→accept journey, plus the existing responsive CSS patterns
(`auto-fit`/`minmax` grid, sticky detail-page CTA under 560px). Not manually screenshotted at every
listed breakpoint (360/390/430) beyond what the responsive CSS rules structurally guarantee.

## 18. Market animations status
**WORKING**, subtle: card hover/press, category pill transitions, filter-panel `<details>` open,
listing-detail entrance (reused existing keyframe). Respects `prefers-reduced-motion`. No new
animation library.

## 19. External connector architecture status
**ARCHITECTURE READY, NOT INTEGRATED.** `ExternalMarketConnector` interface in
`src/server/external-market-connectors.ts`; documented storage design not yet migrated (no writer
would exist for it). Full detail in `docs/EXTERNAL_MARKET_CONNECTORS.md`.

## 20. External markets researched
Six, via live web search (not invented): Twiga Foods, AFEX/ComX, Tridge, Farmcrowdy/Best Foods,
Jiji.ng, Hello Tractor. Classifications: 2× PARTNER CONTACT REQUIRED (Twiga, Tridge), 2× MANUAL
ONLY (Farmcrowdy, Jiji), 2× NOT SUITABLE (AFEX — commodity exchange not livestock classifieds;
Hello Tractor — equipment rental, wrong category). Zero were READY FOR API INTEGRATION. Table and
sources in `docs/EXTERNAL_MARKET_CONNECTORS.md`.

## 21. Real external integrations completed
**Zero, by design.** No platform had a confirmed public self-serve API.

## 22. Export capability
**WORKING.** `GET /api/marketplace/export?format=csv|json` — seller's own published listings only,
public-safe fields only, linked from `/marketplace/mine`.

## 23. Accessibility
Cards are real `<a>` elements (no div-click hacks), filter inputs are labeled, focus states inherit
the existing global `:focus-visible` rule, badges are text (not color-only), `<details>`/`<summary>`
used for progressively-disclosed filters and CTAs. Not independently audited with a screen reader
this session.

## 24. Performance considerations
No map/gallery to lazy-load (neither was built). `discover_livestock_listings` keeps its existing
`LIMIT 100`; no full-listing-set fetch was introduced. No new client-side JS dependency.

## 25. Dependencies added
**None.** No new npm package.

## 26. Migrations added
One: `db/migrations/022_marketplace_experience.sql` — widens `discover_livestock_listings` to 6
params (adds district/category/search filters + seller name) and adds `public_listing_detail(id)`.
No new tables, no new columns on `marketplace_listings`.

## 27. Tests before/after
Before: 182 passed / 5 skipped. After: **188 passed / 5 skipped** (4 new marketplace-database
cases + 4 new marketplace-taxonomy unit tests, minus the pre-existing hardcoded
migration-count assertion in `tests/database.test.ts` that was fixed from 21→22, net +6 tests).

## 28. Playwright before/after
Before: 13 passed. After: **15 passed** (`tests/e2e/marketplace.spec.ts` runs once as
`marketplace-mobile` and once as `marketplace-desktop` in `playwright.config.ts`). Combined
Journeys A/B/C from the brief into one continuous test (shared fixture setup) rather than three
separate tests — documented here as a deliberate scope/time tradeoff, not an oversight.

## 29. Typecheck
Clean (`npx tsc --noEmit -p .`).

## 30. Lint
Clean (`npm run lint`).

## 31. Build
Clean (`npm run build`); all routes including the three new marketplace routes
(`/marketplace/[id]`, `/marketplace/mine`, `/api/marketplace/export`) registered.

## 32. npm audit
0 vulnerabilities.

## 33. Known bugs
None found. (The stale-build 404/wrong-redirect symptoms hit while first testing the new
`/marketplace/mine` redirect were a `next build` cache issue during development, not a shipped
bug — verified fixed after rebuilding.)

## 34. Partially working items
Sell wizard (single form, not multi-step — #10); mobile UX (structurally verified, not
screenshotted at every breakpoint — #17); Playwright journeys combined rather than three separate
tests (#28).

## 35. Deliberately not implemented
Listing photos/upload (#11); radius/nearby search (#6); map view (#7); real external-marketplace
integration (#19–21); saved search; multi-step sell wizard (#10, scoped as partial not absent).
Each has a documented reason in the relevant doc, not just a checkbox.

## 36. Exact next task
Build real listing photos: decide whether the existing private pen-capture storage
(`docs/STORAGE_AND_SPATIAL_UI_HANDOFF.md`, `docs/PEN_CAPTURE_STORAGE.md`) can safely serve a
*public* market image via signed URL with a short TTL, or whether marketplace images need a
genuinely separate public bucket/policy — then add a `marketplace_listing_photos` table (listing
id, storage key, order) and wire upload into `/marketplace/new`, replacing the species-glyph
placeholder. This was the most-requested-but-cut item in the brief and the most architecturally
consequential of everything left undone.

## 37. Handoff path
This document: `docs/SONNET_MARKETPLACE_OVERHAUL_HANDOFF.md`. Session narrative:
`docs/SONNET_MARKETPLACE_OVERHAUL_LOG.md`. UX detail: `docs/MARKET_EXPERIENCE.md`. Privacy detail:
`docs/MARKET_LOCATION_PRIVACY.md`. Connector research: `docs/EXTERNAL_MARKET_CONNECTORS.md`.
Updated core doc: `docs/MARKETPLACE_ARCHITECTURE.md`.

## Commit policy

Per this session's instructions, nothing was committed or pushed. All changes are in the working
tree on `main`, base commit `da7bb58`. `git status --short` at end of session:

```
 M docs/MARKETPLACE_ARCHITECTURE.md
 M playwright.config.ts
 M src/app/globals.css
 M src/app/marketplace-actions.ts
 M src/app/marketplace/page.tsx
 M src/server/marketplace.ts
 M tests/database.test.ts
 M tests/marketplace-database.test.ts
?? db/migrations/022_marketplace_experience.sql
?? docs/EXTERNAL_MARKET_CONNECTORS.md
?? docs/MARKET_EXPERIENCE.md
?? docs/MARKET_LOCATION_PRIVACY.md
?? docs/SONNET_MARKETPLACE_OVERHAUL_HANDOFF.md
?? docs/SONNET_MARKETPLACE_OVERHAUL_LOG.md
?? src/app/api/marketplace/
?? src/app/market-filters.tsx
?? src/app/marketplace-listing-card.tsx
?? src/app/marketplace-taxonomy.ts
?? src/app/marketplace/[id]/
?? src/app/marketplace/mine/
?? src/server/external-market-connectors.ts
?? tests/e2e/marketplace.spec.ts
?? tests/marketplace-taxonomy.test.ts
```
