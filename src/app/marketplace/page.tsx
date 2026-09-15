import Link from "next/link";
import { resolveContext } from "../../server/context";
import { database } from "../../server/database";
import { MarketplaceService } from "../../server/marketplace";
import { roleHasCapability } from "../../domain/auth";
import { speciesProfiles } from "../../domain/species";
import { Heading, Empty } from "../view-components";
import { MarketFilters } from "../market-filters";
import { MarketListingCard } from "../marketplace-listing-card";
import { categoryLabels, categoryOrder } from "../marketplace-taxonomy";

type Filters = { species?: string; country?: string; region?: string; district?: string; category?: string; search?: string };

function withParam(filters: Filters, key: keyof Filters, value: string) {
  const next = { ...filters, [key]: value };
  const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
  return qs ? `/marketplace?${qs}` : "/marketplace";
}

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<Filters> }) {
  const filters = await searchParams;
  const { membership: m } = await resolveContext();
  const s = new MarketplaceService(database(), m.organizationId, m.userId);
  const listings = await s.discover(filters);
  const can = roleHasCapability(m.role, "economics.write");
  const speciesOptions = speciesProfiles.map(p => p.key);

  return <>
    <Heading eyebrow="CREST MARKET" title="Market" detail="Livestock and farm products from real production records. No online payments; exact farm locations stay private." />
    <div className="market-toolbar">
      <MarketFilters values={filters} speciesOptions={speciesOptions} />
      {can && <div className="market-toolbar-actions">
        <Link href="/marketplace/new" className="button-link">Sell from production</Link>
        <Link href="/marketplace/mine" className="button-secondary">My listings & orders</Link>
      </div>}
    </div>
    <nav className="market-categories" aria-label="Categories">
      <Link href={withParam(filters, "category", "")} className={!filters.category ? "active" : ""}>All</Link>
      {categoryOrder.map(c => <Link key={c} href={withParam(filters, "category", c)} className={filters.category === c ? "active" : ""}>{categoryLabels[c]}</Link>)}
    </nav>
    <section>
      {!listings.length
        ? <Empty>
            <span className="empty-title">{Object.keys(filters).length ? "No products match these filters" : "No products listed yet"}</span>
            {Object.keys(filters).length
              ? <>Try clearing a filter or browsing all categories.<br/><Link className="button-secondary" href="/marketplace">Clear filters</Link></>
              : "Check back soon, or list your own production if you sell livestock or farm products."}
          </Empty>
        : <div className="market-grid">{listings.map(l => <MarketListingCard key={l.id} listing={l} />)}</div>}
    </section>
  </>;
}
