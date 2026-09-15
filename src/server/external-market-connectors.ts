// Architecture foundation for external marketplace connectors (docs/EXTERNAL_MARKET_CONNECTORS.md).
// NOTHING in this file talks to a real external marketplace yet -- there is no provider with a
// confirmed, accessible API for Crest Livestock to integrate against today (see the research in
// that doc). This defines the shape a real adapter would implement so that when a genuine partner
// API route appears, it plugs into `MarketplaceService` without redesigning the listing domain.
//
// Crest Livestock's own `marketplace_listings` table (db/migrations/018_production_marketplace.sql)
// remains the single source of truth. A connector only ever pushes/pulls a *projection* of a
// listing that already exists here; it never becomes an alternate place listings are authored.
import type { PublicListing } from "./marketplace";

export type ExternalListingRef = { provider: string; externalId: string; status: "synced" | "pending" | "error"; lastError?: string; lastSyncedAt: string };

/** What a connector is allowed to see: the same public-safe fields the market catalogue already
 * exposes (`PublicListing`) plus the local listing id it maps to. No farm/pen id, no coordinate,
 * no photo, no private note -- a connector cannot leak more than a buyer browsing Crest Market
 * already can. */
export type ExportableListing = PublicListing & { localId: string };

export type ConnectorResult<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * One implementation per external marketplace. A provider that only supports a manual CSV/feed
 * upload (see `docs/EXTERNAL_MARKET_CONNECTORS.md` classification) does not get a class here --
 * it uses `buildExportBatch` below instead, because there is no API call for it to make.
 */
export interface ExternalMarketConnector {
  readonly provider: string;
  /** Create the listing on the external platform. Returns the external listing id to store. */
  publishListing(listing: ExportableListing): Promise<ConnectorResult<ExternalListingRef>>;
  /** Push a changed projection (price, quantity, availability) to an already-published external listing. */
  updateListing(ref: ExternalListingRef, listing: ExportableListing): Promise<ConnectorResult<ExternalListingRef>>;
  /** Remove/deactivate the external listing. Crest Livestock's own withdraw is authoritative regardless of the result. */
  withdrawListing(ref: ExternalListingRef): Promise<ConnectorResult<void>>;
  /** Pull current external status (e.g. sold externally) without assuming push notifications exist. */
  syncListingState(ref: ExternalListingRef): Promise<ConnectorResult<ExternalListingRef>>;
  /** Only implemented by providers whose API can hand back buyer enquiries/orders; absent otherwise. */
  receiveExternalEnquiry?(ref: ExternalListingRef): Promise<ConnectorResult<{ externalOrderId: string; note: string }[]>>;
}

/** Where `external_listing_id`/status/last-sync-error would be persisted per (local listing,
 * provider) pair once a real connector exists. Documented, not created: an empty table with no
 * writer is exactly the kind of unused schema this project avoids adding speculatively (see
 * docs/EXTERNAL_MARKET_CONNECTORS.md, "Storage design (not yet applied)"). */
export type ExternalListingLinkSchema = { organization_id: string; listing_id: string; provider: string; external_id: string; status: ExternalListingRef["status"]; last_error: string | null; last_synced_at: string };

const exportColumns = ["title", "description", "category", "species", "quantity", "unit", "minimum_order", "price", "currency", "public_country", "public_region", "public_district", "fulfillment", "available_from", "available_until", "seller_name"] as const;

function csvCell(value: unknown): string {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The one concrete, real capability in this file today: a privacy-safe export a seller/admin can
 * hand to a manual-only external market (upload form, classifieds board, WhatsApp catalogue). Uses
 * exactly the public projection fields -- never an internal id, farm id or coordinate. */
export function buildExportBatch(listings: readonly ExportableListing[], format: "csv" | "json"): string {
  if (format === "json") return JSON.stringify(listings.map(l => Object.fromEntries(exportColumns.map(c => [c, l[c]]))), null, 2);
  const header = exportColumns.join(",");
  const rows = listings.map(l => exportColumns.map(c => csvCell(l[c])).join(","));
  return [header, ...rows].join("\n");
}
