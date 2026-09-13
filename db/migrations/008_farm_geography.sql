CREATE TABLE farm_geo_features (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, farm_id uuid NOT NULL, zone_id uuid, pen_id uuid,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 120), feature_type text NOT NULL CHECK(feature_type IN ('farm_boundary','zone_boundary','pen_footprint','access_point','water_source','feed_storage','hazard','route')),
 geometry jsonb NOT NULL CHECK(jsonb_typeof(geometry)='object' AND geometry->>'type' IN ('Point','LineString','Polygon') AND jsonb_typeof(geometry->'coordinates')='array' AND octet_length(geometry::text)<=100000),
 srid integer NOT NULL DEFAULT 4326 CHECK(srid=4326), source text NOT NULL CHECK(length(trim(source)) BETWEEN 1 AND 500),
 acquired_at timestamptz NOT NULL CHECK(isfinite(acquired_at)), capture_method text NOT NULL CHECK(length(trim(capture_method)) BETWEEN 1 AND 120), accuracy_m double precision CHECK(accuracy_m>0 AND accuracy_m<'Infinity'::float8),
 created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(organization_id,farm_id) REFERENCES farms(organization_id,id), FOREIGN KEY(organization_id,farm_id,zone_id) REFERENCES zones(organization_id,farm_id,id),
 FOREIGN KEY(organization_id,zone_id,pen_id) REFERENCES pens(organization_id,zone_id,id), FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
 CHECK(pen_id IS NULL OR zone_id IS NOT NULL)
);
CREATE INDEX geography_farm ON farm_geo_features(organization_id,farm_id,created_at DESC);
CREATE FUNCTION validate_farm_geography() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE points jsonb; p jsonb; kind text;
BEGIN
 kind:=NEW.geometry->>'type';
 IF NEW.acquired_at>clock_timestamp() THEN RAISE EXCEPTION 'Acquisition cannot be in the future' USING ERRCODE='23514'; END IF;
 IF kind='Point' THEN points:=jsonb_build_array(NEW.geometry->'coordinates');
 ELSIF kind='LineString' THEN points:=NEW.geometry->'coordinates';
   IF jsonb_array_length(points)<2 THEN RAISE EXCEPTION 'Line needs two points' USING ERRCODE='23514'; END IF;
 ELSE
   IF jsonb_array_length(NEW.geometry->'coordinates')<>1 THEN RAISE EXCEPTION 'Only single-ring polygons supported' USING ERRCODE='23514'; END IF;
   points:=NEW.geometry->'coordinates'->0;
   IF jsonb_array_length(points)<4 OR points->0 IS DISTINCT FROM points->(jsonb_array_length(points)-1) THEN RAISE EXCEPTION 'Polygon ring must close' USING ERRCODE='23514'; END IF;
 END IF;
 IF jsonb_array_length(points)>500 THEN RAISE EXCEPTION 'Geometry exceeds 500 vertices' USING ERRCODE='23514'; END IF;
 FOR p IN SELECT value FROM jsonb_array_elements(points) LOOP
   IF jsonb_typeof(p)<>'array' OR jsonb_array_length(p)<>2 OR jsonb_typeof(p->0)<>'number' OR jsonb_typeof(p->1)<>'number' THEN RAISE EXCEPTION 'Coordinates must be longitude/latitude pairs' USING ERRCODE='23514'; END IF;
   IF NOT((p->>0)::float8 BETWEEN -180 AND 180 AND (p->>1)::float8 BETWEEN -90 AND 90) THEN RAISE EXCEPTION 'Coordinate outside WGS84 range' USING ERRCODE='23514'; END IF;
 END LOOP;
 NEW.created_at:=clock_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER geography_validation BEFORE INSERT ON farm_geo_features FOR EACH ROW EXECUTE FUNCTION validate_farm_geography();
CREATE TRIGGER immutable_geography BEFORE UPDATE OR DELETE ON farm_geo_features FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();
ALTER TABLE farm_geo_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE farm_geo_features FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON farm_geo_features TO crest_app USING(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid) WITH CHECK(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid);
GRANT SELECT,INSERT ON farm_geo_features TO crest_app;
