# Marketplace overhaul session log

2026-09-15. Session objective: make Crest Market feel like a real livestock/agricultural
marketplace rather than an admin feature, without adding speculative database tables. Read
`docs/PRODUCT_CONSTITUTION.md`, `docs/MARKETPLACE_ARCHITECTURE.md`,
`docs/SONNET_FARMER_EXPERIENCE_OVERHAUL_HANDOFF.md`, `docs/SONNET_PRODUCT_VISION_EXPANSION_HANDOFF.md`,
`docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md`, `docs/POST_AUDIT_CORRECTIONS_HANDOFF.md`,
`docs/FINAL_TERMINOLOGY_CLEANUP_HANDOFF.md` first, then the actual marketplace code (the
architecture doc's own rule: repository over prose).

## Starting point

`/marketplace` and `/marketplace/new` existed and worked end-to-end (create/discover/order/revenue,
RLS, `SECURITY DEFINER` functions for public discovery and buyer requests) but the market page was
one dense, minified server component mixing a raw text-input search form, an inline listing list
with no photo/price emphasis/seller identity, the seller's own drafts, and every order — all in
generic `.card`/`.evidence` markup. `discover_livestock_listings` took only
species/country/region and returned no seller identity at all.

## What was built

1. **`db/migrations/022_marketplace_experience.sql`** — widened `discover_livestock_listings` to
   6 params (added district/category/search filters) and added `public_listing_detail(id)` for the
   new listing detail page. Both join `organizations` for a `seller_name` field. No new tables, no
   new columns on `marketplace_listings` — `organizations.name` already existed and was simply
   never joined in.
2. **`src/server/marketplace.ts`** — `PublicListing` gained `seller_name`; `discover()` gained
   `district`/`category`/`search` zod-validated params; new `listing(id)` method for the detail
   page.
3. **`src/app/marketplace-taxonomy.ts`** — category labels (mapped 1:1 to the real
   `marketplace_listings.category` check constraint, no invented categories), species glyph
   placeholders, string-safe money formatting (no float round-trip), and `availabilityOf()`
   deriving Available/Low stock/Sold out from the real net-available quantity.
4. **`src/app/marketplace-listing-card.tsx`** — the reusable `MarketListingCard`.
5. **`src/app/market-filters.tsx`** — search + species/category + Nigeria-aware State/LGA cascade
   (reusing `domain/administrative-geography.ts`, the same dataset `farm-location-fields.tsx`
   uses), with an explicitly disabled "Distance" control and copy explaining why (no listing
   coordinates exist to filter against — see `docs/MARKET_LOCATION_PRIVACY.md`).
6. **`src/app/marketplace/page.tsx`** rewritten as a buyer-only catalogue: search bar, category
   pills, product grid.
7. **`src/app/marketplace/[id]/page.tsx`** (new) — listing detail page.
8. **`src/app/marketplace/mine/page.tsx`** (new) — seller listings (grouped by status) + orders,
   split out of the buyer catalogue page per the brief's explicit instruction not to mix buyer
   browsing and seller administration in one table.
9. **`src/app/marketplace-actions.ts`** — every marketplace server action now redirects to
   `/marketplace/mine` (the seller/buyer activity screen) instead of `/marketplace` (the public
   catalogue), since a split UI makes the old single-page redirect wrong — a seller publishing a
   draft, or a buyer sending an order request, should land where they can see the result.
10. **`src/server/external-market-connectors.ts`** — the `ExternalMarketConnector` adapter
    interface (architecture only, no real provider implemented) and `buildExportBatch()`, a real,
    working CSV/JSON export of a seller's own published listings, served at
    `GET /api/marketplace/export`.
11. **`docs/EXTERNAL_MARKET_CONNECTORS.md`** — researched (live web search, not invented) six
    candidate platforms (Twiga Foods, AFEX/ComX, Tridge, Farmcrowdy/Best Foods, Jiji.ng, Hello
    Tractor); none had a confirmed public self-serve listing API. Classified each per the brief's
    taxonomy.
12. **`docs/MARKET_LOCATION_PRIVACY.md`** — documents the full privacy chain (farm →
    listing → public projection) and, per the brief's explicit fallback instruction, documents
    radius/map search as NOT IMPLEMENTED with the actual reason (no listing coordinate, no buyer
    location — faking either would violate the same principle
    `docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md` already flagged for the unrelated `reach` field).
13. **`docs/MARKET_EXPERIENCE.md`** — the UX-facing summary of everything above.
14. **`docs/MARKETPLACE_ARCHITECTURE.md`** — updated function signatures, "what is not implemented"
    list, and test coverage description.
15. Added `.badge.status-draft/published/withdrawn/requested/accepted/fulfilled/rejected/cancelled`
    and a full `market-*`/`listing-*` CSS block (`src/app/globals.css`) reusing existing tokens
    (`--navy`/`--teal`/`--cream`/`--line`) — no new CSS framework, no new animation library.
16. Tests: `tests/marketplace-taxonomy.test.ts` (new, pure-function unit tests), extended
    `tests/marketplace-database.test.ts` with category/search/district-privacy/seller-name/detail
    coverage, fixed a hardcoded migration-count assertion in `tests/database.test.ts` (21 → 22),
    and added `tests/e2e/marketplace.spec.ts` (registered as two Playwright projects, mobile-375
    and desktop-1440) covering sell-from-production → publish → buyer search/discover → order
    request → seller accept, with an explicit assertion that the buyer's rendered page never
    contains the seller's real LGA even though it was recorded on the farm.

## What was deliberately not built, and why

- **Listing photos** — needs a real storage/migration decision (is the existing private
  pen-capture bucket safe to reuse for public market images, or does it need a separate public
  bucket/signed-URL policy?) that deserved a dedicated pass, not a rushed addition. A species-glyph
  placeholder was used instead of a stock photo.
- **Radius/"use my location" and map view** — no listing coordinate exists; see
  `docs/MARKET_LOCATION_PRIVACY.md` for the full reasoning rather than repeating it here.
- **Multi-step sell wizard** — the existing single-page confirm form was kept and its copy
  polished; restructuring it into a guided multi-screen flow was scoped in the brief but not
  attempted this session given the size of everything else in scope.
- **Real external marketplace publishing** — no researched platform had a confirmed public API;
  building against an unconfirmed one would be guessing at a contract that doesn't exist.

## Verification run at the end of this session

`npm test` (vitest): 188 passed / 5 skipped (up from 182/5 at session start — 6 new tests, one
existing test's hardcoded count fixed). `npx tsc --noEmit`: clean. `npm run lint`: clean.
`npm run build`: clean, all routes including the three new marketplace routes registered.
`npm audit`: 0 vulnerabilities. `npx playwright test`: 15 passed (13 baseline + the new
marketplace journey run on both the mobile-375 and desktop-1440 projects).

See `docs/SONNET_MARKETPLACE_OVERHAUL_HANDOFF.md` for the full 37-point status report and the next
task.
