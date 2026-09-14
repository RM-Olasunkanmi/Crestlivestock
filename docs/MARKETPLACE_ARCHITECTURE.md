# Marketplace architecture

Status: **WORKING** for domestic listing/discovery/order lifecycle and sell-from-production.
**NOT IMPLEMENTED**: payments (see `docs/MARKETPLACE_PAYMENTS_ARCHITECTURE.md`), trust/verification
badges, and international/export-specific metadata.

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

`discover_livestock_listings(species, country, region)` is a `SECURITY DEFINER` SQL function, not
a raw table grant. It is a deliberate public-safe projection: it returns only
title/description/category/species/quantity-available (net of accepted+fulfilled orders,
computed live)/unit/minimum order/price/currency/public location fields/fulfillment/reach/
availability — no organization id, farm id, pen id, exact coordinates, photos, or internal notes.
`MarketplaceService.discover()` calls this function; RLS on the underlying tables still applies to
every other read path. This satisfies "do not just disable RLS for public listings" — a narrow
function stands in for a public read grant.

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
- **Marketplace UI polish** — `/marketplace` and `/marketplace/new` exist and work end-to-end for
  create/discover/order, but there is no photo upload on listings yet, no saved-search, and no
  buyer-facing order history screen beyond the raw `orders()` list. **PARTIALLY WORKING** on UI
  completeness even though the domain/service layer is solid.

## Tests

`tests/marketplace-database.test.ts` covers cross-tenant ownership/write denial, viewer-role
denial, and (per the full test list) listing-from-production, nearby/discovery filtering, order
lifecycle, and public-safe projection field limits.
