# Market location privacy

Status: **WORKING** for state/LGA-level discovery and precision control; **NOT IMPLEMENTED** for
radius/nearby search (see "Why there is no radius search" below). This document is the location
half of `docs/MARKETPLACE_ARCHITECTURE.md`'s "Location privacy" section, expanded for the market
experience overhaul (`docs/SONNET_MARKETPLACE_OVERHAUL_HANDOFF.md`).

## What a listing can ever reveal

`marketplace_listings.public_country` / `public_region` (state) / `public_district` (LGA) are
copied from the farm's real administrative geography **at listing-creation time**, from
`farms.country` / `admin_region` / `admin_district` (migration `015_farm_administrative_geography.sql`).
`public_district` is only ever exposed to a reader when the seller chose
`public_precision = 'district'` on that specific listing (`marketplace/new`'s "Public location
detail" field); the default is state-only. There is no third, finer level -- "community/locality"
text and the farm's actual pin/boundary (`farm_geo_features`, `docs/SPATIAL_ARCHITECTURE.md`) are
**never** copied onto a listing row at all, so there is no precision setting that could accidentally
publish them. This is enforced at the point of listing creation
(`MarketplaceService.create`, `src/server/marketplace.ts`), not by filtering on read.

## What a reader can ever receive

Every public read goes through one of two `SECURITY DEFINER` SQL functions --
`discover_livestock_listings` (search/browse) and `public_listing_detail` (single listing) --
added/widened in migration `022_marketplace_experience.sql`. Both return a fixed, hand-written
column list: title, description, category, species, net-available quantity, unit, minimum order,
price, currency, the three public location fields, fulfillment, reach, availability dates and the
seller's organization display name. Neither function ever selects `organization_id`, `farm_id`,
`zone_id`, `pen_id`, `cycle_id`, a coordinate, a photo or an internal note -- there is no code path
where adding a column to `marketplace_listings` accidentally leaks it to the market, because the
projection is an explicit allow-list, not a `SELECT *` with excluded columns. RLS on the underlying
`marketplace_listings` table still denies direct reads outside these functions; see
`tests/marketplace-database.test.ts` for the automated check that operational identifiers,
coordinates and an intentionally-planted `"PRIVATE EXACT LOCALITY"` string never appear in a public
row, and `tests/e2e/marketplace.spec.ts` for the same guarantee exercised through the real UI
(a seller records a farm in "Abeokuta North" LGA, publishes state-only, and the buyer's rendered
page is asserted to never contain the string `"Abeokuta North"`).

## Seller-facing precision control

The seller chooses precision once, per listing, at creation time (`marketplace/new`): "Country and
state only" (default) or "Also show LGA / district". Because listings are immutable except for
`status` (`docs/MARKETPLACE_ARCHITECTURE.md`), precision cannot be silently loosened after
publication either -- changing it means withdrawing and creating a new draft, which is the same
mechanism that protects price/terms integrity.

## Why there is no radius/"use my location" search

Section 6 of the marketplace overhaul brief asked for radius search where "listing coordinates are
sufficient," and to document it as **PARTIAL** rather than fake it otherwise. Listings do not carry
a coordinate at all -- only state/LGA text -- so there is nothing to compute a distance against.
Two disqualifying reasons this wasn't added by inventing one:

1. **It would require publishing something more precise than sellers currently agree to share.**
   The farm's real coordinate (`farm_geo_features`) is explicitly private by
   `docs/PRODUCT_CONSTITUTION.md` principle 21; deriving even an approximate lat/lng "centroid of
   the LGA" per listing is a real feature (new column, new privacy review, new UI consent) and not
   a one-line addition.
2. **There is also no buyer location.** `discover()`'s `country`/`region`/`district` parameters are
   filters the buyer *chooses*, not a verified device location. A distance filter needs both ends
   real; faking either one produces results that look precise but aren't, which is exactly what
   `docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md` (Medium Finding M4, on the unrelated `reach` field)
   already flagged as unacceptable for this codebase.

**What exists instead:** the market filter bar (`src/app/market-filters.tsx`) offers real
State/LGA filtering (reusing the same Nigeria-aware cascade as farm setup) and shows a disabled
"Distance" control with copy explaining why it's inactive, rather than omitting the concept
silently or offering a control that lies. If radius search is wanted later, the honest path is: add
an explicit, seller-consented approximate public location (e.g., LGA-centroid or a deliberately
jittered point) as a new, separate field -- never derive it from the private farm coordinate by
default.

## Map view

Not implemented this session, for the same reason: there is no privacy-safe coordinate per listing
to plot. Building a map view before that data exists would mean either plotting something
imprecise as if it were precise, or silently falling back to the private farm point -- both
violate this document. See `docs/MARKET_EXPERIENCE.md` for what shipped instead (list-only).
