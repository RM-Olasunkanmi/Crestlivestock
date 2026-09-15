# Market experience

Status: **WORKING** for catalogue browsing, search/category/species/state/LGA filtering, listing
detail, sell-from-production and seller/order management as real, separate screens. **PARTIALLY
WORKING**: sell flow is a single confirm form, not a multi-step wizard; no listing photos exist yet.
**NOT IMPLEMENTED**: radius/nearby search, map view (see `docs/MARKET_LOCATION_PRIVACY.md` for why).
This document describes the buyer/seller-facing redesign; see `docs/MARKETPLACE_ARCHITECTURE.md`
for the underlying data/domain model, which this session extended but did not restructure.

## Why this session existed

Crest Market was technically complete (create/discover/order/revenue all worked, per the prior
`docs/MARKETPLACE_ARCHITECTURE.md`) but read as an internal admin screen: one page mixing a raw
search form, an inline listing table, the seller's own drafts, and every order, all in default
`<article class="card">` markup with no photo, price emphasis, or seller identity. The objective was
narrowly UX: make it read as a market, without adding speculative database tables.

## What changed

### Market home (`/marketplace`, `src/app/marketplace/page.tsx`)
Buyer-only catalogue now: search bar, a collapsible filter panel (species / country / state / LGA /
disabled distance placeholder -- `src/app/market-filters.tsx`), a horizontal category pill row
(`src/app/marketplace-taxonomy.ts`'s `categoryOrder`), and a responsive product grid
(`.market-grid`) of `MarketListingCard`s. Seller actions ("Sell from production", "My listings &
orders") moved to a small toolbar rather than being interleaved with buyer browsing.

### Product card (`src/app/marketplace-listing-card.tsx`)
One reusable card: species-glyph photo placeholder, availability badge (Available / Low stock /
Sold out -- derived from the real net-available quantity `discover_livestock_listings` already
computes, never a fabricated urgency signal), title, category + species, price with unit,
quantity + location, pickup/delivery line, seller's organization name, and a "View →" affordance.
Never renders an internal id, farm id, or coordinate -- it only has access to the public-safe
`PublicListing` type in the first place.

### Search and filtering
`discover_livestock_listings` (migration `022_marketplace_experience.sql`) now accepts `species`,
`country`, `region`, `district`, `category` and `search` (title/description/species `ILIKE`).
District only ever matches a listing that chose `public_precision = 'district'` -- a district
filter cannot accidentally surface a listing that never agreed to show one
(see `docs/MARKET_LOCATION_PRIVACY.md`). Category pills and the species dropdown use the exact
`marketplace_listings.category` enum and `speciesProfiles` keys -- no invented categories.

### Listing detail (`/marketplace/[id]`, new route)
A real product page: image placeholder, price/quantity/species/location/fulfillment/availability
fact grid, seller name, and the order-request form (reused from the old inline flow, now
full-page). Backed by a new `public_listing_detail(id)` SQL function -- same allow-list projection
as discovery, scoped to one row, so there is no path where the detail page needs a
tenant-scoped/private read as a fallback.

### My listings & orders (`/marketplace/mine`, new route, was inline on `/marketplace`)
Seller listings grouped by status (Active / Draft / Withdrawn) with the existing
publish/withdraw actions, plus orders/enquiries (buyer and seller side) with human status labels
(Requested/Accepted/Completed/Rejected/Cancelled) instead of raw enum text. Buyer browsing and
seller administration are now different URLs, per the brief's explicit request not to mix them in
one table. CSV/JSON export links here too (see `docs/EXTERNAL_MARKET_CONNECTORS.md`).

### Sell from production (`/marketplace/new`, unchanged data flow, polished copy)
Still a single confirm-style form pre-filled from the chosen pen/cycle (species, expected
quantity), not a multi-step wizard -- turning it into a true step-by-step flow (What are you
selling? → Quantity → Price → Photos → ... → Preview → Publish) was scoped but not built this
session; see the handoff's "next task." The existing privacy copy ("Do not include your exact farm
address...") and the location-precision choice are unchanged and still the enforcement point for
`docs/MARKET_LOCATION_PRIVACY.md`.

### Images
**NOT IMPLEMENTED.** No listing photo column, no upload flow. A species-appropriate emoji glyph
(`glyphFor` in `marketplace-taxonomy.ts`) stands in everywhere a photo would go, on both the card
and the detail page. This was a deliberate scope cut, not an oversight: real photo support needs a
storage/migration decision (reusing the existing pen-capture-photo private bucket safely for a
*public* market context is a privacy question, not a one-line feature) that deserves its own pass
rather than a rushed addition under this session's time budget. A placeholder is honest; a stock
photo would not be.

### Motion
Card hover/press (`translateY` + shadow, `.15s`), category pill active/hover, filter panel open
(native `<details>`), and listing-detail entrance (`onboarding-in` keyframe, reused rather than
duplicated) -- all inside the existing global `prefers-reduced-motion: reduce` rule
(`src/app/globals.css`), no new animation dependency.

### Mobile
`/marketplace`, `/marketplace/mine` and `/marketplace/[id]` were exercised at 375px via
`tests/e2e/marketplace.spec.ts`'s `marketplace-mobile` Playwright project (see
`playwright.config.ts`) and manually reasoned through at 360/390/430px using the same responsive
CSS patterns already in use elsewhere in the app (`.market-grid`'s `auto-fit`/`minmax`, the sticky
`.listing-cta` on narrow viewports). Desktop (1440px) is covered by a second `marketplace-desktop`
Playwright project running the identical journey.

## What did NOT change

The domain/service layer (`src/domain/marketplace.ts`, `src/server/marketplace.ts` besides the
additive `discover`/`listing` filter params), the immutable-listing model, the order lifecycle, the
revenue-link mechanism, and RLS/SECURITY DEFINER boundaries are all untouched. This was a
presentation-layer and discovery-filter pass on top of an already-correct domain model, not a
schema redesign.
