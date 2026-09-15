import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveContext } from "../../../server/context";
import { database } from "../../../server/database";
import { MarketplaceService } from "../../../server/marketplace";
import { roleHasCapability } from "../../../domain/auth";
import { Heading } from "../../view-components";
import { ProductForm } from "../../product-form";
import { marketplaceAction } from "../../marketplace-actions";
import { categoryLabels, glyphFor, formatMoney, availabilityOf, availabilityLabel } from "../../marketplace-taxonomy";

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { membership: m } = await resolveContext();
  const s = new MarketplaceService(database(), m.organizationId, m.userId);
  const listing = await s.listing(id).catch(() => null);
  if (!listing) notFound();
  const can = roleHasCapability(m.role, "economics.write");
  const mine = can ? await s.mine() : [];
  const isOwn = mine.some(own => own.id === listing.id);
  const location = [listing.public_district, listing.public_region, listing.public_country].filter(Boolean).join(", ");
  const availability = availabilityOf(listing.quantity, listing.minimum_order);
  const fulfillmentLabel = listing.fulfillment === "both" ? "Pickup or delivery (arranged with seller)" : listing.fulfillment === "pickup" ? "Pickup only" : "Delivery only";

  return <>
    <p><Link href="/marketplace">← Back to Market</Link></p>
    <div className="listing-detail">
      <div className="listing-gallery" aria-hidden="true"><span>{glyphFor(listing.species)}</span></div>
      <div className="listing-detail-main">
        <Heading eyebrow={categoryLabels[listing.category] ?? listing.category} title={listing.title} detail={listing.description} />
        <div className="listing-detail-facts">
          <div><span className="eyebrow">Price</span><strong>{listing.currency} {formatMoney(listing.price)} <small>/ {listing.unit}</small></strong></div>
          <div><span className="eyebrow">Available</span><strong>{listing.quantity} {listing.unit}</strong><small>minimum order {listing.minimum_order}</small></div>
          <div><span className="eyebrow">Species</span><strong>{listing.species}</strong></div>
          <div><span className="eyebrow">Location</span><strong>{location || "Not published"}</strong></div>
          <div><span className="eyebrow">Fulfillment</span><strong>{fulfillmentLabel}</strong></div>
          <div><span className="eyebrow">Status</span><strong className={`badge availability-${availability}`}>{availabilityLabel[availability]}</strong></div>
        </div>
        <p className="listing-detail-seller">Sold by <strong>{listing.seller_name}</strong></p>
        <p className="hint">This seller&apos;s exact farm location is not shown. Pickup/delivery is arranged after your request is accepted.</p>
        {can && !isOwn && Number(listing.quantity) > 0 && <div className="listing-cta">
          <details open><summary>Request to buy</summary>
            <ProductForm action={marketplaceAction.bind(null, "request")} submit="Send order request" fields={[
              { name: "id", label: "", type: "hidden", value: crypto.randomUUID() },
              { name: "listingId", label: "", type: "hidden", value: listing.id },
              { name: "quantity", label: "Requested quantity", required: true, value: String(Number(listing.minimum_order)) },
              { name: "fulfillment", label: "Collection or delivery", options: (listing.fulfillment === "both" ? ["pickup", "delivery"] : [listing.fulfillment]).map(v => ({ value: v, label: v })) },
              { name: "note", label: "Enquiry / arrangements", type: "textarea", required: true },
            ]} />
          </details>
        </div>}
        {isOwn && <p className="hint">This is your own listing -- manage it from <Link href="/marketplace/mine">My listings & orders</Link>.</p>}
        {!can && <p className="hint">Sign in as an owner or manager to request to buy.</p>}
        {Number(listing.quantity) <= 0 && <p className="hint">This listing is sold out.</p>}
      </div>
    </div>
  </>;
}
