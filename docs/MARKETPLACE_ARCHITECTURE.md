# Marketplace architecture

Status: **WORKING** for domestic listing/discovery/order lifecycle, sell-from-production, and (as of
the market-experience overhaul, `docs/MARKET_EXPERIENCE.md`) a real catalogue-style buyer UI with
search/category/species/state/LGA filtering and a dedicated seller management screen.
**NOT IMPLEMENTED**: payments (see `docs/MARKETPLACE_PAYMENTS_ARCHITECTURE.md`), trust/verification
badges, international/export-specific metadata, listing photos, radius/map search (see
`docs/MARKET_LOCATION_PRIVACY.md`), and real external-marketplace integration (see
`docs/EXTERNAL_MARKET_CONNECTORS.md`).

## Listings (migration `018_production_marketplace.sql`, `src/domain/marketplace.ts`, `src/server/marketplace.ts`)

`marketplace_listings` ties every listing to a real `pen_id` (management area) and optionally a
`cycle_id` — this is sell-from-production, not a generic classifieds board. `category` is
restricted to `live_livestock, breeding_stock, eggs, milk, manure, livestock_product`, and
`MarketplaceService.create` additionally rejects a category the area's species profile doesn't
support via `marketProducts` (see `docs/MULTI_SPECIES_ARCHITECTURE.md`). Farm country/region must
be set before a listing can be created — no listing without administrative geography.

Live-animal listings (`live_livestock`, `breeding_stock`) are checked against the actual recorded
population for that area at creation (whole animals only, ≤ current population) and again by
database trigger on every publish (`validate_listing_change` in migration
`020_location_and_evidence_integrity.sql`), re-checking against `population_events` under an
advisory lock. Only one live/breeding-stock draft-or-published listing is allowed per area at a
time (`one_live_offer_per_area` unique index) so a farm can't oversell the same animals across
duplicate listings.

Listings are **immutable once created** except for their `status` column
(`draft → published/withdrawn`, `published → withdrawn`); correcting a listing means withdrawing
it and creating a new draft, which keeps a clean evidence trail rather than silently editing
published terms buyers may have already acted on.

## Location privacy

`public_country`/`public_region`/`public_district` are populated from the farm's real
administrative geography at listing time, but `public_district` is only exposed when the seller
explicitly chose `public_precision = 'district'`; the default is state-level only. The exact farm
coordinate, boundary, or pen layout is **never** part of a listing row and is not reachable
through any marketplace read path — see "Public-safe discovery" below.

## Public-safe discovery

`discover_livestock_listings(species, country, region, district, category, search)` is a
`SECURITY DEFINER` SQL function, not a raw table grant (widened from a 3-param to 6-param signature
in migration `022_marketplace_experience.sql` for the market-experience overhaul,
`docs/MARKET_EXPERIENCE.md`). It is a deliberate public-safe projection: it returns only
title/description/category/species/quantity-available (net of accepted+fulfilled orders,
computed live)/unit/minimum order/price/currency/public location fields/fulfillment/reach/
availability/**seller organization display name** — no organization id, farm id, pen id, exact
coordinates, photos, or internal notes. `district` only ever matches a listing whose seller chose
`public_precision='district'` — see `docs/MARKET_LOCATION_PRIVACY.md`. `search` is a plain
`ILIKE` over title/description/species, not semantic search. A sibling function,
`public_listing_detail(id)`, returns the identical projection for a single listing (the market
detail page, `/marketplace/[id]`) so a listing URL never needs a tenant-scoped fallback read.
`MarketplaceService.discover()`/`.listing()` call these functions; RLS on the underlying tables
still applies to every other read path. This satisfies "do not just disable RLS for public
listings" — a narrow function stands in for a public read grant.

**`reach` is stored and returned but not enforced (corrected `docs/PROGRESSIVE_ONBOARDING.md`-style
overstatement, see `docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md` Medium Finding M4).** The system has
no concept of a buyer's own location at all — `discover()`'s `country`/`region` parameters are
search filters the buyer chooses, not a verified buyer location — so there is nothing honest to
filter `reach` against without adding a new buyer-location feature, which is out of scope for a
correction pass. Decision: **Option B (hide, don't fake-enforce).** The seller-facing "Market
reach" picker has been removed from `src/app/marketplace/new/page.tsx`; `reach` now defaults to
`"national"` server-side (`src/domain/marketplace.ts`) so no seller is shown a control that implies
an audience restriction the system cannot honor. The `reach` column and its value in
`discover_livestock_listings`'s return row are both kept for schema/API compatibility (existing
listings, the `marketplace-database.test.ts` fixture, and any future real implementation), but nothing
in the current UI claims it does anything. If buyer-location-aware `reach` enforcement is wanted
later, it needs a real buyer-location input first — that is a feature addition, not a bug fix.

## Orders / enquiries

`marketplace_orders` uses `request_livestock_order(...)`, another `SECURITY DEFINER` function, so
a buyer organization can create an order against a seller's listing despite RLS normally scoping
rows to one tenant — the function itself enforces buyer role (owner/manager), request-id
idempotency (a retried identical request returns the same order; a changed one is rejected),
listing availability, quantity/minimum-order bounds, and fulfillment-option compatibility, and
explicitly rejects self-dealing (`seller_organization_id <> buyer_organization_id` at the table
level). Status lifecycle (`requested → accepted/rejected/cancelled`, `accepted → fulfilled/
cancelled`) is enforced by `validate_marketplace_order_change`, which also re-checks remaining
listing quantity at accept time and appends every transition to `marketplace_order_events`
(immutable audit trail).

## Sell from production

A listing's `pen_id`/`cycle_id` link back into existing farm records is the "sell from production"
path — a listing is created *from* a management area (and optionally a specific production
cycle), pre-scoped to that area's species and current population, rather than being a free-standing
product entry.

## Economics link

`MarketplaceService.revenue(orderId)` is opt-in and explicit: it only works for the seller, only
on a `fulfilled` order, is idempotent (repeat calls return the same `economic_records` id via
`marketplace_revenue_links`), and never fires automatically on status transition. Revenue is not
silently created — a human must call it. `marketplace_revenue_links` rows are append-only.

## What is NOT implemented

- **Payments** — no processor integration; see `docs/MARKETPLACE_PAYMENTS_ARCHITECTURE.md`.
- **International/export metadata** (export-capable flag, documentation status, destinations,
  logistics terms) — `reach` stops at `national`. **NOT IMPLEMENTED.**
- **Trust/verification badges** (account verified, completed-transaction count, seller rating) —
  no such fields exist yet. **NOT IMPLEMENTED.**
- **Listing photos** — no photo column, no upload flow; a species-glyph placeholder stands in on
  every card and the detail page. **NOT IMPLEMENTED** — see `docs/MARKET_EXPERIENCE.md`.
- **Radius/"nearby" and map search** — listings carry only state/LGA text, never a coordinate, so
  there is nothing to plot or measure distance against without a new, separately-consented public
  location field. **NOT IMPLEMENTED** — see `docs/MARKET_LOCATION_PRIVACY.md` for the full
  reasoning.
- **Multi-step sell wizard** — `/marketplace/new` is one confirm-style form pre-filled from the
  chosen pen/cycle, not a guided multi-screen flow. **PARTIALLY WORKING.**
- **Real external marketplace integration** — `src/server/external-market-connectors.ts` defines
  the adapter interface a real integration would implement, plus a working CSV/JSON export for
  manual re-listing elsewhere. No platform is actually integrated. **ARCHITECTURE READY, NOT
  INTEGRATED** — see `docs/EXTERNAL_MARKET_CONNECTORS.md`.
- **Marketplace UI as a catalogue** — as of the market-experience overhaul (`docs/MARKET_EXPERIENCE.md`),
  `/marketplace` (buyer catalogue: search/category/species/state/LGA filters, product cards),
  `/marketplace/[id]` (listing detail), `/marketplace/mine` (seller listings + orders, split from
  buyer browsing) and `/marketplace/new` (sell-from-production) all exist and work end-to-end.
  **WORKING**, superseding the earlier "no saved-search, no buyer order history screen" gap — order
  history now lives on `/marketplace/mine` for both buyer and seller roles (saved search is still
  not implemented).

## Tests

`tests/marketplace-database.test.ts` covers cross-tenant ownership/write denial, viewer-role
denial, listing-from-production, discovery filtering (species/country/region/**district/
category/search**), order lifecycle, and public-safe projection field limits (including the added
**seller name is present but no operational id is**, and **district-precision listings are only
discoverable by their exact district**). `tests/marketplace-taxonomy.test.ts` unit-tests the
availability/money/category helpers. `tests/e2e/marketplace.spec.ts` (desktop + mobile Playwright
projects) exercises sell → publish → buyer discover/search → order → seller accept end-to-end,
asserting the buyer's rendered page never contains the seller's real LGA.
