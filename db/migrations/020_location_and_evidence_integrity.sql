ALTER TABLE farm_geo_features DROP CONSTRAINT farm_geo_features_feature_type_check;
ALTER TABLE farm_geo_features ADD CONSTRAINT farm_geo_features_feature_type_check CHECK(feature_type IN ('farm_location','farm_boundary','zone_boundary','pen_footprint','access_point','water_source','feed_storage','hazard','route'));
ALTER TABLE field_observations ADD COLUMN source_type text CHECK(source_type IS NULL OR source_type IN ('manual_crest','crest_sensor','camera_vision','survey123','crest_track','import','api','system'));
-- Existing rows remain NULL/unknown, not retroactively assigned an invented source.
CREATE FUNCTION validate_individual_event_time() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.observed_at>clock_timestamp() THEN RAISE EXCEPTION 'Observation cannot be future dated' USING ERRCODE='23514'; END IF;
 NEW.recorded_at:=clock_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER individual_event_time BEFORE INSERT ON individual_animal_events FOR EACH ROW EXECUTE FUNCTION validate_individual_event_time();
CREATE FUNCTION validate_detection_local_position() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE l pen_layouts; p jsonb;
BEGIN
 p:=NEW.local_position;
 IF p IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO l FROM pen_layouts WHERE pen_id=NEW.pen_id AND organization_id=NEW.organization_id;
 IF NOT FOUND OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR jsonb_typeof(p->'x') IS DISTINCT FROM 'number' OR jsonb_typeof(p->'y') IS DISTINCT FROM 'number' OR jsonb_typeof(p->'accuracyM') IS DISTINCT FROM 'number' OR p->>'method' IS DISTINCT FROM 'external_approximation' OR length(trim(COALESCE(p->>'label',''))) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Measured area and approximate location metadata required' USING ERRCODE='23514'; END IF;
 IF NOT ((p->>'x')::float8 BETWEEN 0 AND l.length_m AND (p->>'y')::float8 BETWEEN 0 AND l.width_m AND (p->>'accuracyM')::float8>0 AND (p->>'accuracyM')::float8<'Infinity'::float8) THEN RAISE EXCEPTION 'Position outside local area bounds' USING ERRCODE='23514'; END IF;
 IF p ? 'z' AND (jsonb_typeof(p->'z') IS DISTINCT FROM 'number' OR NOT ((p->>'z')::float8>=0 AND (p->>'z')::float8<'Infinity'::float8 AND (l.height_m IS NULL OR (p->>'z')::float8<=l.height_m))) THEN RAISE EXCEPTION 'Invalid local height' USING ERRCODE='23514'; END IF;
 NEW.recorded_at:=clock_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER detection_local_position BEFORE INSERT ON automated_animal_observations FOR EACH ROW EXECUTE FUNCTION validate_detection_local_position();
CREATE FUNCTION validate_listing_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE available bigint;
BEGIN
 IF TG_OP='INSERT' AND NEW.status<>'draft' THEN RAISE EXCEPTION 'Listings start as private drafts' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' THEN
  IF (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') OR NOT ((OLD.status='draft' AND NEW.status IN ('published','withdrawn')) OR (OLD.status='published' AND NEW.status='withdrawn')) THEN RAISE EXCEPTION 'Listing terms are immutable; withdraw and create a new draft' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.status='published' AND NEW.category IN ('live_livestock','breeding_stock') THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.pen_id::text,0));
  SELECT COALESCE(sum(quantity),0) INTO available FROM population_events WHERE pen_id=NEW.pen_id;
  IF NEW.quantity>available OR NEW.quantity<>floor(NEW.quantity) THEN RAISE EXCEPTION 'Listed animals exceed current recorded population' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER listing_validation BEFORE INSERT OR UPDATE ON marketplace_listings FOR EACH ROW EXECUTE FUNCTION validate_listing_change();
