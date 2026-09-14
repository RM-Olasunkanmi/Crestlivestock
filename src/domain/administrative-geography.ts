// Configurable administrative-geography reference data (docs/PRODUCT_CONSTITUTION.md #3).
// This is reference/config data, not a hardcoded assumption that Crest Livestock only operates in
// Nigeria: `farms.country` / `admin_region` / `admin_district` (migration 015) remain plain
// optional text columns, so any country/state/LGA combination can be entered even if it is not
// listed here. This module only powers a friendlier picker for the country currently seeded.
//
// Provenance: Nigerian state list is the 36 states plus the Federal Capital Territory, sourced from
// the National Bureau of Statistics administrative structure (public, standard list, no external
// API call). LGA-level reference data (774 LGAs) is NOT included in this pass -- see
// docs/MULTI_SPECIES_ARCHITECTURE.md's honesty table. Until it is added, `admin_district` stays a
// free-text field for every country, Nigeria included.

export type CountryOption = { code: string; name: string };

/** Deliberately small starter list, not exhaustive. Any country can still be entered as free text. */
export const seededCountries: readonly CountryOption[] = [
  { code: "NG", name: "Nigeria" },
  { code: "GH", name: "Ghana" },
  { code: "KE", name: "Kenya" },
  { code: "ZA", name: "South Africa" },
];

/** Source: Nigeria's 36 states + FCT, standard federal administrative list. */
export const nigerianStates: readonly string[] = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno",
  "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Federal Capital Territory",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos",
  "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto",
  "Taraba", "Yobe", "Zamfara",
];

/** LGA reference data is not implemented yet; callers should treat this as a free-text field. */
export const lgasByState: Readonly<Record<string, readonly string[]>> = {};

export function regionsForCountry(countryCode: string): readonly string[] {
  return countryCode === "NG" ? nigerianStates : [];
}
