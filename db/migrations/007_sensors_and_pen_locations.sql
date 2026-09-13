CREATE TABLE pen_layouts (
  pen_id uuid PRIMARY KEY, organization_id uuid NOT NULL,
  length_m double precision NOT NULL CHECK(length_m>0 AND length_m<=10000), width_m double precision NOT NULL CHECK(width_m>0 AND width_m<=10000),
  height_m double precision CHECK(height_m>0 AND height_m<=100), grid_interval_m double precision NOT NULL CHECK(grid_interval_m>0 AND grid_interval_m<=1000),
  origin_description text NOT NULL CHECK(length(trim(origin_description)) BETWEEN 1 AND 200), orientation_degrees double precision NOT NULL CHECK(orientation_degrees>=0 AND orientation_degrees<360),
  reference_label text NOT NULL CHECK(length(trim(reference_label)) BETWEEN 1 AND 120), created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(organization_id,pen_id) REFERENCES pens(organization_id,id),
  FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
  CHECK(length_m/grid_interval_m<=100 AND width_m/grid_interval_m<=100)
);
CREATE TABLE sensor_devices (
  id uuid PRIMARY KEY, organization_id uuid NOT NULL, farm_id uuid NOT NULL, zone_id uuid, pen_id uuid,
  name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 120), external_device_id text NOT NULL CHECK(length(trim(external_device_id)) BETWEEN 1 AND 120),
  device_type text NOT NULL CHECK(length(trim(device_type)) BETWEEN 1 AND 80), manufacturer text, model text,
  lifecycle_status text NOT NULL DEFAULT 'installed' CHECK(lifecycle_status IN ('installed','maintenance','retired')),
  installed_at timestamptz CHECK(isfinite(installed_at)), last_seen_at timestamptz,
  stale_after_minutes integer NOT NULL DEFAULT 15 CHECK(stale_after_minutes BETWEEN 1 AND 10080), offline_after_minutes integer NOT NULL DEFAULT 60 CHECK(offline_after_minutes>stale_after_minutes AND offline_after_minutes<=43200),
  created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(organization_id,id), UNIQUE(organization_id,external_device_id),
  FOREIGN KEY(organization_id,farm_id) REFERENCES farms(organization_id,id), FOREIGN KEY(organization_id,farm_id,zone_id) REFERENCES zones(organization_id,farm_id,id),
  FOREIGN KEY(organization_id,zone_id,pen_id) REFERENCES pens(organization_id,zone_id,id),
  FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id), CHECK(pen_id IS NULL OR zone_id IS NOT NULL)
);
CREATE TABLE sensor_channels (
  organization_id uuid NOT NULL, sensor_id uuid NOT NULL, metric text NOT NULL CHECK(metric ~ '^[a-z][a-z0-9_]{0,63}$'),
  unit text NOT NULL CHECK(length(trim(unit)) BETWEEN 1 AND 40), warning_low double precision, warning_high double precision, critical_low double precision, critical_high double precision,
  created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(sensor_id,metric), UNIQUE(organization_id,sensor_id,metric,unit),
  FOREIGN KEY(organization_id,sensor_id) REFERENCES sensor_devices(organization_id,id),
  FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
  CHECK(warning_low IS NULL OR (warning_low>'-Infinity'::float8 AND warning_low<'Infinity'::float8)),
  CHECK(warning_high IS NULL OR (warning_high>'-Infinity'::float8 AND warning_high<'Infinity'::float8)),
  CHECK(critical_low IS NULL OR (critical_low>'-Infinity'::float8 AND critical_low<'Infinity'::float8)),
  CHECK(critical_high IS NULL OR (critical_high>'-Infinity'::float8 AND critical_high<'Infinity'::float8)),
  CHECK(warning_low IS NULL OR warning_high IS NULL OR warning_low<warning_high),
  CHECK(critical_low IS NULL OR warning_low IS NULL OR critical_low<=warning_low),
  CHECK(critical_high IS NULL OR warning_high IS NULL OR critical_high>=warning_high),
  CHECK(critical_low IS NULL OR critical_high IS NULL OR critical_low<critical_high),
  CHECK(critical_low IS NULL OR warning_high IS NULL OR critical_low<warning_high),
  CHECK(critical_high IS NULL OR warning_low IS NULL OR critical_high>warning_low)
);
CREATE TABLE sensor_readings (
  id uuid PRIMARY KEY, organization_id uuid NOT NULL, sensor_id uuid NOT NULL, metric text NOT NULL, value double precision NOT NULL CHECK(value>'-Infinity'::float8 AND value<'Infinity'::float8),
  unit text NOT NULL, observed_at timestamptz NOT NULL CHECK(isfinite(observed_at)), received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  quality text NOT NULL CHECK(quality IN ('valid','suspect','invalid')), source text NOT NULL CHECK(length(trim(source)) BETWEEN 1 AND 120), created_by_user_id uuid NOT NULL,
  FOREIGN KEY(organization_id,sensor_id,metric,unit) REFERENCES sensor_channels(organization_id,sensor_id,metric,unit),
  FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE INDEX telemetry_latest ON sensor_readings(organization_id,sensor_id,metric,observed_at DESC,received_at DESC,id);
CREATE INDEX telemetry_history ON sensor_readings(organization_id,sensor_id,received_at DESC);
CREATE INDEX devices_location ON sensor_devices(organization_id,pen_id);
CREATE FUNCTION validate_sensor_reading() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.observed_at>clock_timestamp() THEN RAISE EXCEPTION 'Reading cannot be in the future' USING ERRCODE='23514'; END IF;
  PERFORM 1 FROM sensor_devices WHERE id=NEW.sensor_id AND organization_id=NEW.organization_id AND lifecycle_status='installed' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only installed devices accept readings' USING ERRCODE='23514'; END IF;
  NEW.received_at:=clock_timestamp();
  UPDATE sensor_devices SET last_seen_at=GREATEST(last_seen_at,NEW.observed_at),updated_at=clock_timestamp() WHERE id=NEW.sensor_id;
  RETURN NEW;
END $$;
CREATE TRIGGER reading_validation BEFORE INSERT ON sensor_readings FOR EACH ROW EXECUTE FUNCTION validate_sensor_reading();
CREATE TABLE sensor_placements (
  id uuid PRIMARY KEY, organization_id uuid NOT NULL, sensor_id uuid NOT NULL, pen_id uuid NOT NULL,
  local_x double precision NOT NULL, local_y double precision NOT NULL, local_z double precision,
  location_label text NOT NULL CHECK(length(trim(location_label)) BETWEEN 1 AND 120), landmark_description text NOT NULL CHECK(length(trim(landmark_description)) BETWEEN 1 AND 1000),
  created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(organization_id,sensor_id) REFERENCES sensor_devices(organization_id,id), FOREIGN KEY(organization_id,pen_id) REFERENCES pens(organization_id,id),
  FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE INDEX placement_latest ON sensor_placements(organization_id,sensor_id,created_at DESC,id);
CREATE FUNCTION validate_sensor_placement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE layout pen_layouts;
BEGIN
  SELECT * INTO layout FROM pen_layouts WHERE pen_id=NEW.pen_id AND organization_id=NEW.organization_id;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM sensor_devices WHERE id=NEW.sensor_id AND pen_id=NEW.pen_id AND organization_id=NEW.organization_id) THEN
    RAISE EXCEPTION 'Device must belong to a pen with a configured local layout' USING ERRCODE='23514'; END IF;
  IF NOT (NEW.local_x>=0 AND NEW.local_x<=layout.length_m AND NEW.local_y>=0 AND NEW.local_y<=layout.width_m)
    OR (NEW.local_z IS NOT NULL AND NOT(NEW.local_z>=0 AND NEW.local_z<'Infinity'::float8 AND (layout.height_m IS NULL OR NEW.local_z<=layout.height_m))) THEN
    RAISE EXCEPTION 'Coordinates must lie inside the pen dimensions' USING ERRCODE='23514'; END IF;
  NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER placement_validation BEFORE INSERT ON sensor_placements FOR EACH ROW EXECUTE FUNCTION validate_sensor_placement();
CREATE TABLE task_sensor_links (
  organization_id uuid NOT NULL, task_id uuid PRIMARY KEY, sensor_id uuid NOT NULL,
  FOREIGN KEY(organization_id,task_id) REFERENCES tasks(organization_id,id), FOREIGN KEY(organization_id,sensor_id) REFERENCES sensor_devices(organization_id,id)
);
CREATE FUNCTION validate_task_sensor_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM tasks t JOIN sensor_devices s ON s.organization_id=t.organization_id AND s.farm_id=t.farm_id AND s.zone_id IS NOT DISTINCT FROM t.zone_id AND s.pen_id IS NOT DISTINCT FROM t.pen_id
    WHERE t.id=NEW.task_id AND s.id=NEW.sensor_id AND t.organization_id=NEW.organization_id) THEN
    RAISE EXCEPTION 'Task must exactly match sensor location' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_sensor_validation BEFORE INSERT ON task_sensor_links FOR EACH ROW EXECUTE FUNCTION validate_task_sensor_link();
CREATE TABLE pen_captures (
  capture_id uuid PRIMARY KEY, organization_id uuid NOT NULL, pen_id uuid NOT NULL,
  capture_type text NOT NULL CHECK(capture_type IN ('photo','panorama','guided_sequence','reconstructed_model')),
  file_reference text NOT NULL CHECK(length(trim(file_reference)) BETWEEN 1 AND 500), captured_at timestamptz NOT NULL CHECK(isfinite(captured_at)),
  captured_by_user_id uuid NOT NULL, viewpoint text NOT NULL CHECK(length(trim(viewpoint)) BETWEEN 1 AND 200), notes text NOT NULL DEFAULT '' CHECK(length(notes)<=2000), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(organization_id,pen_id) REFERENCES pens(organization_id,id), FOREIGN KEY(organization_id,captured_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
DO $$ DECLARE tbl text; BEGIN
  FOREACH tbl IN ARRAY ARRAY['pen_layouts','sensor_devices','sensor_channels','sensor_readings','sensor_placements','task_sensor_links','pen_captures'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',tbl);
    EXECUTE format('CREATE POLICY tenant_scope ON %I TO crest_app USING(organization_id=nullif(current_setting(''crest.organization_id'',true),'''')::uuid) WITH CHECK(organization_id=nullif(current_setting(''crest.organization_id'',true),'''')::uuid)',tbl);
    EXECUTE format('GRANT SELECT,INSERT ON %I TO crest_app',tbl);
    IF tbl<>'sensor_devices' THEN EXECUTE format('CREATE TRIGGER immutable_evidence BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation()',tbl); END IF;
  END LOOP;
END $$;
GRANT UPDATE(last_seen_at,updated_at) ON sensor_devices TO crest_app;
