import { it, expect } from "vitest";
import { resolveSpeciesProfile, speciesProfileByKey, genericSpeciesProfile, speciesProfiles } from "../src/domain/species";

it("matches free-text species to the right profile via key or alias", () => {
  expect(resolveSpeciesProfile("Chicken / broiler").key).toBe("poultry");
  expect(resolveSpeciesProfile("Boer goat").key).toBe("goat");
  expect(resolveSpeciesProfile("Dairy cow").key).toBe("cattle");
  expect(resolveSpeciesProfile("Yorkshire pig").key).toBe("pig");
});

it("falls back to the generic profile for unmatched or empty species text", () => {
  expect(resolveSpeciesProfile("Ostrich")).toBe(genericSpeciesProfile);
  expect(resolveSpeciesProfile("")).toBe(genericSpeciesProfile);
  expect(resolveSpeciesProfile(null)).toBe(genericSpeciesProfile);
  expect(resolveSpeciesProfile(undefined)).toBe(genericSpeciesProfile);
});

it("every profile declares distinct terminology and a nonempty event/measurement set", () => {
  for (const p of speciesProfiles) {
    expect(p.groupLabel.length).toBeGreaterThan(0);
    expect(p.areaLabel.length).toBeGreaterThan(0);
    expect(p.productionEvents.length).toBeGreaterThan(0);
    expect(p.healthEvents.length).toBeGreaterThan(0);
  }
});

it("speciesProfileByKey resolves known keys and falls back for unknown ones", () => {
  expect(speciesProfileByKey("goat").label).toBe("Goat");
  expect(speciesProfileByKey("unknown-species")).toBe(genericSpeciesProfile);
});
