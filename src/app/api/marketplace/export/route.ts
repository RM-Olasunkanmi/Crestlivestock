import { resolveContext } from "../../../../server/context";
import { database } from "../../../../server/database";
import { MarketplaceService } from "../../../../server/marketplace";
import { roleHasCapability } from "../../../../domain/auth";
import { buildExportBatch, type ExportableListing } from "../../../../server/external-market-connectors";

// Generic export for manual external-market workflows (docs/EXTERNAL_MARKET_CONNECTORS.md). Only
// the seller's own published listings, projected to exactly the public-safe fields the market
// catalogue already exposes -- never an internal id, farm id, pen id or coordinate.
export async function GET(request: Request) {
  const format = new URL(request.url).searchParams.get("format") === "json" ? "json" : "csv";
  const { membership: m } = await resolveContext();
  if (!roleHasCapability(m.role, "economics.write")) return new Response("Owner or manager permission is required.", { status: 403 });
  const mine = await new MarketplaceService(database(), m.organizationId, m.userId).mine();
  const rows: ExportableListing[] = mine.filter(l => l.status === "published").map(l => ({ ...l, localId: l.id }));
  const body = buildExportBatch(rows, format);
  return new Response(body, { headers: { "Content-Type": format === "json" ? "application/json" : "text/csv", "Content-Disposition": `attachment; filename="crest-market-listings.${format}"` } });
}
