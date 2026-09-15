# External market connectors

Status: **ARCHITECTURE READY, NOT INTEGRATED.** `src/server/external-market-connectors.ts` defines
the interface a real connector would implement (`ExternalMarketConnector`) and one real, working
capability that needs no partner API at all: a privacy-safe CSV/JSON export
(`buildExportBatch`, served at `GET /api/marketplace/export?format=csv|json`, linked from
`/marketplace/mine`). **No listing is published to any external platform by this codebase.** This
document exists so that when a genuine partner API appears, there is a defined seam to build
against instead of inventing one under time pressure -- and so nobody mistakes the interface for a
working integration.

## The interface

```ts
interface ExternalMarketConnector {
  readonly provider: string;
  publishListing(listing: ExportableListing): Promise<ConnectorResult<ExternalListingRef>>;
  updateListing(ref: ExternalListingRef, listing: ExportableListing): Promise<ConnectorResult<ExternalListingRef>>;
  withdrawListing(ref: ExternalListingRef): Promise<ConnectorResult<void>>;
  syncListingState(ref: ExternalListingRef): Promise<ConnectorResult<ExternalListingRef>>;
  receiveExternalEnquiry?(ref: ExternalListingRef): Promise<ConnectorResult<{ externalOrderId: string; note: string }[]>>;
}
```

`ExportableListing` is exactly the public-safe `PublicListing` projection
(`discover_livestock_listings`/`public_listing_detail`, see `docs/MARKETPLACE_ARCHITECTURE.md`) plus
the local listing id -- a connector can never see more than a buyer browsing Crest Market already
can: no organization id, farm id, pen id, coordinate or photo. `Crest Livestock's own
`marketplace_listings` table stays the single source of truth; a connector only ever mirrors a
listing that already exists there, it never becomes an alternate place a listing is authored.
`receiveExternalEnquiry` is optional because most candidate providers below have no API that could
hand a buyer enquiry back to Crest Livestock at all.

## Storage design (not yet applied)

If/when a real connector is built, one small table would record the external mapping:

```
external_listing_id: organization_id, listing_id, provider, external_id, status, last_error, last_synced_at
```

This is documented, not migrated -- an empty table with no writer is exactly the kind of
speculative schema this project avoids (see `docs/PRODUCT_CONSTITUTION.md`). It gets created in the
same migration that ships the first real connector.

## Research: current external market options (as of this session, September 2026)

Researched live via web search rather than invented; each is classified per the session brief.
None were integrated -- classification only. "Suitable for Crest Livestock" judges livestock/agri
relevance and a plausible integration route, not business priority.

| Platform | Countries | Market type | Livestock/agri relevance | Public API | Partner API | Seller API | Feed/export | Classification | Notes |
|---|---|---|---|---|---|---|---|---|---|
| **Twiga Foods** | Kenya (expanding East Africa) | B2B fresh produce/FMCG marketplace | Produce-focused, not livestock-specific | Not publicly documented | Google Cloud/Incentro tech partnership exists; an engineering GitHub org is public but no seller-listing API found | None found | None found | **PARTNER CONTACT REQUIRED** | No public seller API surfaced; would need direct business development contact. [Google Cloud](https://cloud.google.com/blog/topics/partners/twiga-foods-uses-tech-to-reduce-food-insecurity/), [Twiga Engineering](https://github.com/twigaeng) |
| **AFEX Commodities Exchange (ComX)** | Nigeria, pan-African ambitions | Licensed commodity exchange (grains/commodities, not live animals) | Commodity/agri, not livestock | None found | Membership-based exchange access, not a REST API | N/A -- trading membership, not a listing feed | None found | **NOT SUITABLE** | Structured as a regulated exchange for tradable commodities, not a livestock classifieds/marketplace; no live-animal category. [AFEX](https://www.afex.africa/) |
| **Tridge** | Global (200+ markets) | B2B agri-food sourcing/price intelligence marketplace | Broad agri-food, unclear live-animal support | Documented API for price/market data and sourcing | Yes -- sourcing/seller tooling exists on the platform | Sourcing Hub lets suppliers list products | None found | **PARTNER CONTACT REQUIRED** | Has a real, documented API, but scope (global trade data, sourcing automation) and livestock-category fit need direct confirmation with Tridge before building anything. [Tridge Sourcing Hub](https://www.tridge.com/about/tridge-sourcing-hub) |
| **Farmcrowdy / Best Foods** | Nigeria | Agri-input + livestock/meat marketplace (via Best Foods acquisition) | Directly livestock-relevant (livestock production and meat processing) | None found | None found | None found | Manual listing only, as far as could be determined | **MANUAL ONLY** | No public or partner API surfaced; likely requires direct business relationship given its integrated supply-chain model. [Food Manufacturing](https://www.foodmanufacturing.com/capital-investment/news/21116461/lagosbased-farmcrowdy-acquires-meat-processor-best-foods-lp) |
| **Jiji.ng (Jiji Africa)** | Nigeria, Kenya, Ghana, Uganda, Tanzania | General classifieds (has a livestock/agriculture category) | Generic classifieds, not livestock-specialized | No official public seller API found (only unofficial third-party scrapers, which this project will not use -- scraping against a platform's terms is out of scope) | Unknown/undocumented | Manual seller flow (photos + description) via their app/site | Manual only | **MANUAL ONLY** | Largest reach of anything researched, but only a manual "create ad" flow could be exported to today; a genuine feed/API needs direct outreach to confirm existence. [Jiji seller FAQ](https://jiji.ng/faq/43) |
| **Hello Tractor** | 16 African countries incl. Nigeria | Equipment-sharing/fleet marketplace (tractors), not a livestock/product marketplace | Adjacent (mechanization), not livestock listings | Not publicly documented for third-party listing integration | John Deere equipment-connectivity partnership exists but is OEM-focused, not a general seller API | N/A | None found | **NOT SUITABLE** | Different product category entirely (equipment rental, not livestock/produce sale) -- included because it was named as a candidate, ruled out on relevance. [AgFunder News](https://agfundernews.com/why-john-deere-invested-in-africas-hello-tractor) |

### What this means for Crest Livestock today

No researched platform offered a confirmed, publicly documented, self-serve seller API for
livestock listings. The realistic near-term path for any of them is the **CSV/JSON export**
already built (`buildExportBatch`), used to manually re-list on a platform like Jiji or Farmcrowdy,
not an automated sync. **Building a live `ExternalMarketConnector` implementation for any of these
platforms is NOT IMPLEMENTED and should not be scheduled until a named platform confirms a real,
accessible API through direct partner contact** -- see the "PARTNER CONTACT REQUIRED" rows above
for where that outreach would start.
