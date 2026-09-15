// Shared market vocabulary. Categories are the exact `marketplace_listings.category` values
// (db/migrations/018_production_marketplace.sql) -- this module only supplies farmer-facing
// labels/icons for them, it never invents a category the schema doesn't support.
export const categoryLabels: Record<string, string> = {
  live_livestock: "Live Animals",
  breeding_stock: "Breeding Stock",
  eggs: "Eggs",
  milk: "Milk",
  manure: "Animal By-products",
  livestock_product: "Processed / Farm Products",
};
export const categoryOrder = ["live_livestock", "breeding_stock", "eggs", "milk", "livestock_product", "manure"] as const;

// Placeholder-only: no stock photography exists for listings (see docs/MARKET_EXPERIENCE.md,
// "Image handling: NOT IMPLEMENTED"), so a species glyph stands in for a photo everywhere a card
// or detail page would otherwise show one.
export const speciesGlyph: Record<string, string> = {
  poultry: "\u{1F414}", goat: "\u{1F410}", sheep: "\u{1F411}", cattle: "\u{1F404}", pig: "\u{1F416}", rabbit: "\u{1F407}",
};
export function glyphFor(species: string): string {
  return speciesGlyph[species.toLowerCase()] ?? "\u{1F33E}";
}

/** Money is stored/transmitted as an exact string (numeric(18,2)); this only inserts thousands
 * separators on the string -- it never round-trips through a float. */
export function formatMoney(value: string): string {
  const [whole, frac] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac ? `${grouped}.${frac}` : grouped;
}

export type Availability = "available" | "low_stock" | "sold_out";
/** Derived purely from the real net-available quantity discover_livestock_listings already
 * computes (listed quantity minus accepted/fulfilled orders) -- never a fabricated urgency
 * signal. "Low stock" is a plain multiple of the listing's own minimum order. */
export function availabilityOf(quantity: string, minimumOrder: string): Availability {
  const q = Number(quantity), min = Number(minimumOrder) || 1;
  if (q <= 0) return "sold_out";
  if (q <= min * 2) return "low_stock";
  return "available";
}
export const availabilityLabel: Record<Availability, string> = { available: "Available", low_stock: "Low stock", sold_out: "Sold out" };
