import Link from "next/link";
import type { PublicListing } from "../server/marketplace";
import { categoryLabels, glyphFor, formatMoney, availabilityOf, availabilityLabel } from "./marketplace-taxonomy";

export function MarketListingCard({ listing, owned }: { listing: PublicListing; owned?: boolean }) {
  const location = [listing.public_district, listing.public_region, listing.public_country].filter(Boolean).join(", ");
  const availability = availabilityOf(listing.quantity, listing.minimum_order);
  const fulfillmentLabel = listing.fulfillment === "both" ? "Pickup • Delivery negotiable" : listing.fulfillment === "pickup" ? "Pickup only" : "Delivery only";
  return <Link href={`/marketplace/${listing.id}`} className={`listing-card${owned ? " listing-card-owned" : ""}`}>
    <div className="listing-card-photo" aria-hidden="true"><span>{glyphFor(listing.species)}</span></div>
    <div className="listing-card-body">
      <span className={`badge availability-${availability}`}>{availabilityLabel[availability]}</span>
      <h3>{listing.title}</h3>
      <p className="listing-card-meta">{categoryLabels[listing.category] ?? listing.category} · {listing.species}</p>
      <p className="listing-card-price">{listing.currency} {formatMoney(listing.price)} <span>/ {listing.unit}</span></p>
      <p className="listing-card-line">{listing.quantity} {listing.unit} available{location ? ` • ${location}` : ""}</p>
      <p className="listing-card-line muted">{fulfillmentLabel}</p>
      <p className="listing-card-seller">{listing.seller_name}</p>
      <span className="link-label">View →</span>
    </div>
  </Link>;
}
