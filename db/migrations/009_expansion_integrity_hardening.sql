-- Preserve species scope and bigint ledger precision in all NEW snapshots. Existing evidence is untouched.
CREATE OR REPLACE FUNCTION cycle_population_snapshot(c production_cycles, opening boolean) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE p record; result jsonb := '[]'::jsonb; population bigint; version bigint;
BEGIN
  FOR p IN SELECT pens.id FROM pens JOIN zones z ON z.id=pens.zone_id
    WHERE pens.organization_id=c.organization_id AND z.farm_id=c.farm_id
      AND (c.zone_id IS NULL OR z.id=c.zone_id) AND (c.pen_id IS NULL OR pens.id=c.pen_id)
      AND ((opening AND lower(trim(pens.species))=lower(trim(c.species))) OR
        (NOT opening AND EXISTS(SELECT 1 FROM jsonb_array_elements(c.opening_evidence->'pens') e WHERE e->>'penId'=pens.id::text))) ORDER BY pens.id LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(p.id::text,0));
    SELECT COALESCE(sum(quantity),0),COALESCE(max(sequence),0) INTO population,version FROM population_events WHERE pen_id=p.id;
    result:=result||jsonb_build_array(jsonb_build_object('penId',p.id,'population',population,'version',version::text));
  END LOOP;
  IF jsonb_array_length(result)=0 THEN RAISE EXCEPTION 'Cycle needs pens matching its species exactly (case-insensitive)' USING ERRCODE='23514'; END IF;
  RETURN jsonb_build_object('basis','ledger_snapshot','capturedAt',clock_timestamp(),'pens',result);
END $$;
-- Cancelled active cycles also retain their final accounting boundary; never accrue later movements.
CREATE FUNCTION capture_cycle_cancellation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='active' AND NEW.status='cancelled' THEN NEW.closing_evidence:=cycle_population_snapshot(NEW,false); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zz_cycle_cancellation BEFORE UPDATE ON production_cycles FOR EACH ROW EXECUTE FUNCTION capture_cycle_cancellation();
CREATE FUNCTION require_geography_shape() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.geometry->>'type' IS NULL OR jsonb_typeof(NEW.geometry->'coordinates') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'Geometry type and coordinate array are required' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER a_geography_required BEFORE INSERT ON farm_geo_features FOR EACH ROW EXECUTE FUNCTION require_geography_shape();
CREATE FUNCTION bound_sensor_channels() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM sensor_devices WHERE id=NEW.sensor_id AND organization_id=NEW.organization_id FOR UPDATE;
 IF (SELECT count(*) FROM sensor_channels WHERE sensor_id=NEW.sensor_id)>=32 THEN
   RAISE EXCEPTION 'Device channel limit is 32' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER channel_limit BEFORE INSERT ON sensor_channels FOR EACH ROW EXECUTE FUNCTION bound_sensor_channels();
CREATE FUNCTION validate_pen_capture() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.captured_at>clock_timestamp() THEN RAISE EXCEPTION 'Capture cannot be future dated' USING ERRCODE='23514'; END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER capture_validation BEFORE INSERT ON pen_captures FOR EACH ROW EXECUTE FUNCTION validate_pen_capture();
