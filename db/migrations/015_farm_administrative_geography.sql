-- Farm administrative geography (docs/PRODUCT_CONSTITUTION.md #3, #9; docs/MULTI_SPECIES_ARCHITECTURE.md).
-- Additive and fully optional: a farm created before this migration, or one that never bothers to
-- fill these in, remains completely valid. This is administrative/political geography ("what state
-- and LGA is this farm in") and is deliberately separate from farm_geo_features' WGS84 geometry
-- (srid=4326 points/lines/polygons) -- the two systems answer different questions and must never be
-- conflated (Product Constitution #10).
ALTER TABLE farms
  ADD COLUMN country text CHECK (country IS NULL OR length(trim(country)) BETWEEN 1 AND 120),
  ADD COLUMN admin_region text CHECK (admin_region IS NULL OR length(trim(admin_region)) BETWEEN 1 AND 120),
  ADD COLUMN admin_district text CHECK (admin_district IS NULL OR length(trim(admin_district)) BETWEEN 1 AND 120),
  ADD COLUMN locality text CHECK (locality IS NULL OR length(trim(locality)) BETWEEN 1 AND 120);
COMMENT ON COLUMN farms.country IS 'Country name or ISO code, farmer-entered or picked from reference data. Optional.';
COMMENT ON COLUMN farms.admin_region IS 'First-level administrative division (e.g. Nigerian State, or a US/other-country equivalent). Optional.';
COMMENT ON COLUMN farms.admin_district IS 'Second-level administrative division (e.g. Nigerian LGA, or a county/district equivalent). Optional.';
COMMENT ON COLUMN farms.locality IS 'Community/locality free text, finer than admin_district. Optional.';
