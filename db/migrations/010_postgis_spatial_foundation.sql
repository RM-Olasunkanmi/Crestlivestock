-- PostGIS spatial foundation. Additive only: the existing `geometry` jsonb column on
-- farm_geo_features stays the portable, provider-independent source of truth for the API/UI layer
-- (see docs/SPATIAL_ARCHITECTURE.md). `geom` is a PostGIS-queryable projection derived from it and
-- kept in sync by trigger, so GeographyService/Zod validation and every existing writer are
-- unchanged.
--
-- This whole migration is a no-op (recorded, but skips every statement below) on a server without
-- the `postgis` extension available -- e.g. the local PGlite driver used for fast local dev/tests,
-- whose bundled build does not include the postgis contrib module (verified: PGlite 0.5.8 lists no
-- postgis.cjs under dist/contrib, and `CREATE EXTENSION postgis` fails with "extension is not
-- available"). farm_geo_features simply keeps its jsonb-only representation there, which is exactly
-- the fallback this table's dual-representation design was built for. Every statement below is
-- wrapped in EXECUTE so the PL/pgSQL compiler never has to resolve the `geometry` type (which does
-- not exist without postgis) just to parse this migration -- only actually running it does. On a
-- real PostgreSQL/Supabase server with postgis installed (verified against the real Crest Livestock
-- Supabase staging project, ref upllftxmmlrojewlptkv, on 2026-09-13: PostGIS 3.3.7), every statement
-- below runs for real.
DO $migration010$
DECLARE postgis_available boolean;
BEGIN
  SELECT EXISTS(SELECT 1 FROM pg_available_extensions WHERE name='postgis') INTO postgis_available;
  IF NOT postgis_available THEN
    RAISE NOTICE 'postgis extension not available on this server; skipping PostGIS spatial foundation. farm_geo_features keeps its jsonb-only geometry representation. See docs/SPATIAL_ARCHITECTURE.md.';
    RETURN;
  END IF;

  EXECUTE 'CREATE EXTENSION IF NOT EXISTS postgis';
  EXECUTE 'ALTER TABLE farm_geo_features ADD COLUMN geom geometry(Geometry,4326)';

  -- Keeps `geom` derived from `geometry` on every insert. farm_geo_features rows are immutable
  -- (immutable_geography below), so INSERT is the only path that ever needs to populate it.
  EXECUTE $func$CREATE FUNCTION sync_farm_geometry() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $body$
  BEGIN
    NEW.geom:=ST_SetSRID(ST_GeomFromGeoJSON(NEW.geometry::text),4326);
    IF NOT ST_IsValid(NEW.geom) THEN
      RAISE EXCEPTION 'Geometry failed PostGIS validity check: %',ST_IsValidReason(NEW.geom) USING ERRCODE='23514';
    END IF;
    IF GeometryType(NEW.geom) NOT IN ('POINT','LINESTRING','POLYGON') THEN
      RAISE EXCEPTION 'Unsupported PostGIS geometry type: %',GeometryType(NEW.geom) USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END $body$$func$;
  -- Name sorts after 008's "geography_validation" (BEFORE INSERT) so the jsonb shape/WGS84-range
  -- checks run first; this trigger only has to handle geometry PostGIS itself would also reject.
  EXECUTE 'CREATE TRIGGER geometry_postgis_sync BEFORE INSERT ON farm_geo_features FOR EACH ROW EXECUTE FUNCTION sync_farm_geometry()';

  -- Backfill any rows inserted before this migration. farm_geo_features is append-only
  -- (immutable_geography rejects every UPDATE unconditionally, including from this migration's own
  -- role), so the guard is suspended for this single controlled backfill transaction only -- no
  -- application code path is ever granted this. Malformed legacy geometry is left as geom=NULL and
  -- reported via RAISE NOTICE rather than silently "fixed"; the original jsonb evidence is untouched
  -- either way.
  EXECUTE 'ALTER TABLE farm_geo_features DISABLE TRIGGER immutable_geography';
  EXECUTE $backfill$DO $bf$
  DECLARE r farm_geo_features%ROWTYPE; g geometry; quarantined integer := 0;
  BEGIN
    FOR r IN SELECT * FROM farm_geo_features WHERE geom IS NULL LOOP
      BEGIN
        g := ST_SetSRID(ST_GeomFromGeoJSON(r.geometry::text),4326);
        IF NOT ST_IsValid(g) THEN
          RAISE WARNING 'Quarantined invalid legacy geometry on farm_geo_features.id=%: %',r.id,ST_IsValidReason(g);
          quarantined := quarantined + 1;
          CONTINUE;
        END IF;
        UPDATE farm_geo_features SET geom=g WHERE id=r.id;
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Quarantined unparseable legacy geometry on farm_geo_features.id=%: %',r.id,SQLERRM;
        quarantined := quarantined + 1;
      END;
    END LOOP;
    IF quarantined > 0 THEN RAISE NOTICE '% legacy geo feature row(s) left with geom=NULL pending manual review',quarantined; END IF;
  END $bf$$backfill$;
  EXECUTE 'ALTER TABLE farm_geo_features ENABLE TRIGGER immutable_geography';

  -- GiST index for spatial predicates (ST_Contains/ST_DWithin/ST_Extent). Farm/tenant scoping
  -- already has the btree `geography_farm` index from migration 008; queries filter by that first
  -- and then apply the spatial predicate, so no composite spatial index is added speculatively.
  EXECUTE 'CREATE INDEX geography_geom_gist ON farm_geo_features USING GIST(geom)';

  -- crest_app already has table-level SELECT/INSERT on farm_geo_features from migration 008; a
  -- table-level grant covers new columns automatically, so no new GRANT is needed for `geom`.
END $migration010$;
