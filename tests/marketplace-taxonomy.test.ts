import { it, expect } from "vitest";
import { availabilityOf, formatMoney, glyphFor, categoryLabels, categoryOrder } from "../src/app/marketplace-taxonomy";

it("availability is derived from real net quantity and minimum order, not a fabricated signal", () => {
  expect(availabilityOf("0", "1")).toBe("sold_out");
  expect(availabilityOf("2", "5")).toBe("low_stock");
  expect(availabilityOf("2", "1")).toBe("low_stock");
  expect(availabilityOf("50", "1")).toBe("available");
});

it("money formatting only adds separators to the exact string, never round-trips through a float", () => {
  expect(formatMoney("1234567.50")).toBe("1,234,567.50");
  expect(formatMoney("100")).toBe("100");
  expect(formatMoney("0.10")).toBe("0.10");
});

it("species glyph falls back to a generic placeholder for unmapped species", () => {
  expect(glyphFor("goat")).not.toBe(glyphFor("cattle"));
  expect(glyphFor("unknown-species")).toBeTruthy();
});

it("every marketplace_listings category (018_production_marketplace.sql) has a farmer-facing label", () => {
  const schemaCategories = ["live_livestock", "breeding_stock", "eggs", "milk", "manure", "livestock_product"];
  for (const c of schemaCategories) expect(categoryLabels[c]).toBeTruthy();
  for (const c of categoryOrder) expect(schemaCategories).toContain(c);
});
