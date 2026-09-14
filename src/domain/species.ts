// Species-aware configuration layer (docs/MULTI_SPECIES_ARCHITECTURE.md).
// Pens/cycles keep species as free text (docs/DOMAIN_MODEL.md) so an operator is never blocked by
// an incomplete species list. This module maps that free text to a farmer-facing profile that
// drives terminology, relevant events and measurements — never a per-species branch scattered
// through forms/services. Unknown or unmatched species fall back to the generic profile: they are
// fully usable, just without species-specific language.

export type SpeciesProfile = {
  key: string;
  label: string;
  groupLabel: string;
  individualLabel: string;
  areaLabel: string;
  supportsIndividualTracking: boolean;
  productionEvents: readonly string[];
  healthEvents: readonly string[];
  measurements: readonly string[];
  aliases: readonly string[];
  marketProducts?: readonly string[];
  recommendedSensors?: readonly string[];
  behaviour?: { validation: "NOT_VALIDATED"; automaticMortality: false };
};

const profile = (p: Omit<SpeciesProfile, "aliases"> & { aliases?: readonly string[] }): SpeciesProfile => ({
  aliases: [], marketProducts: ["live_livestock","breeding_stock","manure","livestock_product"], recommendedSensors: [], behaviour: { validation: "NOT_VALIDATED", automaticMortality: false }, ...p,
});

export const speciesProfiles: readonly SpeciesProfile[] = [
  profile({
    key: "poultry", label: "Poultry", groupLabel: "Flock", individualLabel: "Bird", areaLabel: "House",
    supportsIndividualTracking: false,
    marketProducts: ["live_livestock","breeding_stock","eggs","manure","livestock_product"],
    productionEvents: ["placement", "egg_collection", "feed_delivery", "vaccination", "sale", "slaughter"],
    healthEvents: ["mortality", "culling", "disease_signs", "vaccination"],
    measurements: ["average_weight_g", "feed_intake_kg", "water_intake_l", "egg_count"],
    aliases: ["chicken", "broiler", "layer", "turkey", "duck", "quail"],
  }),
  profile({
    key: "goat", label: "Goat", groupLabel: "Herd", individualLabel: "Goat", areaLabel: "Paddock",
    marketProducts: ["live_livestock","breeding_stock","milk","manure","livestock_product"],
    supportsIndividualTracking: true,
    productionEvents: ["kidding", "weaning", "breeding", "sale"],
    healthEvents: ["mortality", "deworming", "vaccination", "disease_signs", "injury"],
    measurements: ["weight_kg", "body_condition_score"],
  }),
  profile({
    key: "sheep", label: "Sheep", groupLabel: "Flock", individualLabel: "Sheep", areaLabel: "Paddock",
    supportsIndividualTracking: true,
    productionEvents: ["lambing", "weaning", "shearing", "breeding", "sale"],
    healthEvents: ["mortality", "deworming", "vaccination", "disease_signs", "injury"],
    measurements: ["weight_kg", "body_condition_score", "wool_yield_kg"],
  }),
  profile({
    key: "cattle", label: "Cattle", groupLabel: "Herd", individualLabel: "Animal", areaLabel: "Pasture",
    marketProducts: ["live_livestock","breeding_stock","milk","manure","livestock_product"],
    supportsIndividualTracking: true,
    productionEvents: ["calving", "weaning", "breeding", "milking", "sale"],
    healthEvents: ["mortality", "deworming", "vaccination", "disease_signs", "injury"],
    measurements: ["weight_kg", "milk_yield_l", "body_condition_score"],
    aliases: ["cow", "bull", "calf"],
  }),
  profile({
    key: "pig", label: "Pig", groupLabel: "Herd", individualLabel: "Pig", areaLabel: "Pen",
    supportsIndividualTracking: true,
    productionEvents: ["farrowing", "weaning", "breeding", "sale", "slaughter"],
    healthEvents: ["mortality", "deworming", "vaccination", "disease_signs", "injury"],
    measurements: ["weight_kg", "feed_intake_kg"],
    aliases: ["swine", "hog", "sow", "boar"],
  }),
  profile({
    key: "rabbit", label: "Rabbit", groupLabel: "Herd", individualLabel: "Rabbit", areaLabel: "Hutch",
    supportsIndividualTracking: true,
    productionEvents: ["kindling", "weaning", "breeding", "sale"],
    healthEvents: ["mortality", "disease_signs", "injury"],
    measurements: ["weight_kg"],
  }),
] as const;

export const genericSpeciesProfile: SpeciesProfile = profile({
  key: "other", label: "Livestock", groupLabel: "Group", individualLabel: "Animal", areaLabel: "Area",
  supportsIndividualTracking: true,
  productionEvents: ["acquisition", "sale"],
  healthEvents: ["mortality", "disease_signs", "injury"],
  measurements: ["weight_kg"],
});

/** Best-effort match of a free-text species field (e.g. "Chicken / broiler") to a profile. */
export function resolveSpeciesProfile(freeText: string | null | undefined): SpeciesProfile {
  const text = (freeText ?? "").toLowerCase();
  if (!text.trim()) return genericSpeciesProfile;
  for (const p of speciesProfiles) {
    const words = text.split(/[^\p{L}\p{N}]+/u);
    if (words.includes(p.key) || p.aliases.some(alias => words.includes(alias))) return p;
  }
  return genericSpeciesProfile;
}

export const speciesProfileByKey = (key: string): SpeciesProfile =>
  speciesProfiles.find(p => p.key === key) ?? genericSpeciesProfile;
