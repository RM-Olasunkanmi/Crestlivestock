-- Registries identify animals/groups within existing management areas; they do not add animals
-- to the area population ledger. Observations and human reviews are independent append-only evidence.
CREATE TABLE livestock_groups (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, pen_id uuid NOT NULL,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 120), species text NOT NULL,
 notes text NOT NULL DEFAULT '' CHECK(length(notes)<=2000), created_by_user_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(organization_id,pen_id,id),
 FOREIGN KEY(organization_id,pen_id) REFERENCES pens(organization_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE TABLE individual_animals (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, pen_id uuid NOT NULL, group_id uuid,
 species text NOT NULL, tag text NOT NULL CHECK(length(trim(tag)) BETWEEN 1 AND 120),
 name text NOT NULL DEFAULT '' CHECK(length(name)<=120), sex text NOT NULL CHECK(sex IN ('female','male','unknown')),
 breed text NOT NULL DEFAULT '' CHECK(length(breed)<=120), date_of_birth date,
 acquisition_source text NOT NULL CHECK(length(trim(acquisition_source)) BETWEEN 1 AND 200),
 notes text NOT NULL DEFAULT '' CHECK(length(notes)<=2000), created_by_user_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(organization_id,id), UNIQUE(organization_id,tag),
 FOREIGN KEY(organization_id,pen_id) REFERENCES pens(organization_id,id),
 FOREIGN KEY(organization_id,pen_id,group_id) REFERENCES livestock_groups(organization_id,pen_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE TABLE individual_animal_events (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, animal_id uuid NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('health_observation','weight','breeding_status','vaccination','deworming')),
 value double precision CHECK(value>0 AND value<'Infinity'::float8),
 note text NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 2000), source text NOT NULL CHECK(length(trim(source)) BETWEEN 1 AND 200),
 observed_at timestamptz NOT NULL CHECK(isfinite(observed_at)), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 created_by_user_id uuid NOT NULL,
 FOREIGN KEY(organization_id,animal_id) REFERENCES individual_animals(organization_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
 CHECK((event_type='weight')=(value IS NOT NULL))
);
CREATE TABLE automated_animal_observations (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, pen_id uuid NOT NULL, sensor_id uuid,
 species text NOT NULL, observation_type text NOT NULL CHECK(observation_type IN ('estimated_count','activity_estimate','unusual_inactivity','possible_mortality','crowding','unusual_movement','welfare_concern')),
 observed_at timestamptz NOT NULL CHECK(isfinite(observed_at)), value double precision CHECK(value>=0 AND value<'Infinity'::float8),
 confidence double precision NOT NULL CHECK(confidence BETWEEN 0 AND 1),
 local_position jsonb, capture_id uuid, model_version text NOT NULL CHECK(length(trim(model_version)) BETWEEN 1 AND 120),
 source text NOT NULL CHECK(source IN ('crest_sensor','camera_vision','api','import')),
 external_event_id text NOT NULL CHECK(length(trim(external_event_id)) BETWEEN 1 AND 200),
 created_by_user_id uuid NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(organization_id,id), UNIQUE(organization_id,pen_id,id), UNIQUE(organization_id,source,external_event_id),
 FOREIGN KEY(organization_id,pen_id) REFERENCES pens(organization_id,id),
 FOREIGN KEY(organization_id,sensor_id) REFERENCES sensor_devices(organization_id,id),
 FOREIGN KEY(organization_id,pen_id,capture_id) REFERENCES pen_captures(organization_id,pen_id,capture_id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
 CHECK(observation_type<>'estimated_count' OR (value IS NOT NULL AND value=floor(value)))
);
CREATE TABLE animal_observation_reviews (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, observation_id uuid NOT NULL,
 status text NOT NULL CHECK(status IN ('acknowledged','verified','rejected','resolved')),
 note text NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 2000), created_by_user_id uuid NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(), sequence bigint GENERATED ALWAYS AS IDENTITY,
 FOREIGN KEY(organization_id,observation_id) REFERENCES automated_animal_observations(organization_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE TABLE animal_observation_mortality (
 organization_id uuid NOT NULL, pen_id uuid NOT NULL, observation_id uuid PRIMARY KEY, event_id uuid NOT NULL UNIQUE REFERENCES population_events(id),
 created_by_user_id uuid NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(organization_id,pen_id,observation_id) REFERENCES automated_animal_observations(organization_id,pen_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE FUNCTION validate_animal_registry() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pens p WHERE p.id=NEW.pen_id AND p.organization_id=NEW.organization_id AND lower(trim(p.species))=lower(trim(NEW.species))) THEN
  RAISE EXCEPTION 'Species must match the management area' USING ERRCODE='23514'; END IF;
 IF TG_TABLE_NAME='individual_animals' AND NEW.date_of_birth>current_date THEN RAISE EXCEPTION 'Birth date cannot be future dated' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
-- Separate function: referencing an absent field on another record type is unsafe in PL/pgSQL.
CREATE FUNCTION validate_group_species() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pens p WHERE p.id=NEW.pen_id AND p.organization_id=NEW.organization_id AND lower(trim(p.species))=lower(trim(NEW.species))) THEN
 RAISE EXCEPTION 'Species must match the management area' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER animal_registry_validation BEFORE INSERT ON individual_animals FOR EACH ROW EXECUTE FUNCTION validate_animal_registry();
CREATE TRIGGER group_registry_validation BEFORE INSERT ON livestock_groups FOR EACH ROW EXECUTE FUNCTION validate_group_species();
CREATE FUNCTION validate_automated_observation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.observed_at>clock_timestamp() OR NOT EXISTS(SELECT 1 FROM pens WHERE id=NEW.pen_id AND organization_id=NEW.organization_id AND lower(trim(species))=lower(trim(NEW.species))) THEN
 RAISE EXCEPTION 'Observation needs matching species and a non-future time' USING ERRCODE='23514'; END IF;
 IF NEW.sensor_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM sensor_devices WHERE id=NEW.sensor_id AND organization_id=NEW.organization_id AND pen_id=NEW.pen_id) THEN
 RAISE EXCEPTION 'Camera/device must belong to the observed area' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER automated_observation_validation BEFORE INSERT ON automated_animal_observations FOR EACH ROW EXECUTE FUNCTION validate_automated_observation();
CREATE FUNCTION validate_animal_review() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prior text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.observation_id::text,17));
 SELECT status INTO prior FROM animal_observation_reviews WHERE observation_id=NEW.observation_id ORDER BY sequence DESC LIMIT 1;
 prior:=COALESCE(prior,'detected');
 IF NOT ((prior='detected' AND NEW.status IN ('acknowledged','verified','rejected')) OR (prior='acknowledged' AND NEW.status IN ('verified','rejected')) OR (prior='verified' AND NEW.status='resolved')) THEN
 RAISE EXCEPTION 'Invalid observation review transition' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER animal_review_validation BEFORE INSERT ON animal_observation_reviews FOR EACH ROW EXECUTE FUNCTION validate_animal_review();
CREATE FUNCTION validate_verified_mortality() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE review text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.observation_id::text,17));
 SELECT status INTO review FROM animal_observation_reviews WHERE observation_id=NEW.observation_id ORDER BY sequence DESC LIMIT 1;
 IF review IS DISTINCT FROM 'verified' OR NOT EXISTS(SELECT 1 FROM population_events e WHERE e.id=NEW.event_id AND e.organization_id=NEW.organization_id AND e.pen_id=NEW.pen_id AND e.event_type='mortality' AND e.created_by_user_id=NEW.created_by_user_id) THEN
 RAISE EXCEPTION 'Explicit verified mortality evidence required' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mortality_verification BEFORE INSERT ON animal_observation_mortality FOR EACH ROW EXECUTE FUNCTION validate_verified_mortality();
CREATE INDEX animals_area ON individual_animals(organization_id,pen_id);
CREATE INDEX animal_events_history ON individual_animal_events(organization_id,animal_id,observed_at DESC);
CREATE INDEX automated_observations_area ON automated_animal_observations(organization_id,pen_id,observed_at DESC);
CREATE INDEX observation_review_history ON animal_observation_reviews(organization_id,observation_id,sequence DESC);
DO $$ DECLARE tbl text; BEGIN
 FOREACH tbl IN ARRAY ARRAY['livestock_groups','individual_animals','individual_animal_events','automated_animal_observations','animal_observation_reviews','animal_observation_mortality'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',tbl);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',tbl);
  EXECUTE format('CREATE POLICY tenant_scope ON %I TO crest_app USING(organization_id=nullif(current_setting(''crest.organization_id'',true),'''')::uuid) WITH CHECK(organization_id=nullif(current_setting(''crest.organization_id'',true),'''')::uuid)',tbl);
  EXECUTE format('GRANT SELECT,INSERT ON %I TO crest_app',tbl);
  EXECUTE format('CREATE TRIGGER immutable_evidence BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation()',tbl);
 END LOOP;
 FOREACH tbl IN ARRAY ARRAY['livestock_groups','individual_animals','automated_animal_observations','animal_observation_mortality'] LOOP
  EXECUTE format('CREATE POLICY farm_access ON %I AS RESTRICTIVE TO crest_app USING(EXISTS(SELECT 1 FROM pens p WHERE p.id=pen_id)) WITH CHECK(EXISTS(SELECT 1 FROM pens p WHERE p.id=pen_id))',tbl);
 END LOOP;
END $$;
CREATE POLICY farm_access ON individual_animal_events AS RESTRICTIVE TO crest_app USING(EXISTS(SELECT 1 FROM individual_animals a WHERE a.id=animal_id)) WITH CHECK(EXISTS(SELECT 1 FROM individual_animals a WHERE a.id=animal_id));
CREATE POLICY farm_access ON animal_observation_reviews AS RESTRICTIVE TO crest_app USING(EXISTS(SELECT 1 FROM automated_animal_observations o WHERE o.id=observation_id)) WITH CHECK(EXISTS(SELECT 1 FROM automated_animal_observations o WHERE o.id=observation_id));
GRANT USAGE ON SEQUENCE animal_observation_reviews_sequence_seq TO crest_app;
