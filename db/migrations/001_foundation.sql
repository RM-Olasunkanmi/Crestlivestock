-- PostgreSQL 16+; also executed unchanged by PGlite in development/tests.
CREATE ROLE crest_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT crest_app TO CURRENT_USER;

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE farms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  code text NOT NULL CHECK (code ~ '^[A-Z0-9_-]{1,32}$'), description text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id), UNIQUE (organization_id, code)
);
CREATE TABLE zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
  farm_id uuid NOT NULL, name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  code text NOT NULL CHECK (code ~ '^[A-Z0-9_-]{1,32}$'), description text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, farm_id) REFERENCES farms(organization_id, id),
  UNIQUE (organization_id, id), UNIQUE (farm_id, code)
);
CREATE TABLE pens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
  zone_id uuid NOT NULL, name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  code text NOT NULL CHECK (code ~ '^[A-Z0-9_-]{1,32}$'), capacity integer CHECK (capacity > 0),
  species text NOT NULL CHECK (length(trim(species)) BETWEEN 1 AND 80),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, zone_id) REFERENCES zones(organization_id, id),
  UNIQUE (organization_id, id), UNIQUE (zone_id, code)
);
CREATE TABLE physical_count_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, pen_id uuid NOT NULL,
  observed_count integer NOT NULL CHECK (observed_count >= 0),
  expected_at_recording bigint NOT NULL CHECK (expected_at_recording >= 0),
  observed_at timestamptz NOT NULL CHECK (isfinite(observed_at)), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  note text CHECK (length(note) <= 2000), source text NOT NULL CHECK (length(trim(source)) BETWEEN 1 AND 200),
  FOREIGN KEY (organization_id, pen_id) REFERENCES pens(organization_id, id),
  UNIQUE (organization_id, pen_id, id)
);
CREATE TABLE population_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  organization_id uuid NOT NULL, pen_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('opening_balance','acquisition','birth','mortality','sale','slaughter','adjustment','reconciliation')),
  quantity integer NOT NULL CHECK (quantity <> 0),
  occurred_at timestamptz NOT NULL CHECK (isfinite(occurred_at)), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  note text CHECK (length(note) <= 2000), source text NOT NULL CHECK (length(trim(source)) BETWEEN 1 AND 200),
  observation_id uuid,
  FOREIGN KEY (organization_id, pen_id) REFERENCES pens(organization_id, id),
  FOREIGN KEY (organization_id, pen_id, observation_id) REFERENCES physical_count_observations(organization_id, pen_id, id),
  CHECK ((event_type IN ('opening_balance','acquisition','birth') AND quantity > 0)
    OR (event_type IN ('mortality','sale','slaughter') AND quantity < 0)
    OR event_type IN ('adjustment','reconciliation')),
  CHECK (event_type NOT IN ('adjustment','reconciliation') OR (note IS NOT NULL AND length(trim(note)) > 0)),
  CHECK ((event_type = 'reconciliation') = (observation_id IS NOT NULL)),
  UNIQUE (observation_id)
);
CREATE UNIQUE INDEX one_opening_per_pen ON population_events(pen_id) WHERE event_type = 'opening_balance';
CREATE INDEX zones_owner ON zones(organization_id, farm_id);
CREATE INDEX pens_owner ON pens(organization_id, zone_id);
CREATE INDEX events_history ON population_events(organization_id, pen_id, occurred_at, sequence);
CREATE INDEX counts_history ON physical_count_observations(organization_id, pen_id, observed_at DESC, recorded_at DESC);

CREATE FUNCTION reject_evidence_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Evidence is append-only; record an explicit correction' USING ERRCODE = '23514'; END $$;
CREATE TRIGGER immutable_events BEFORE UPDATE OR DELETE ON population_events FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();
CREATE TRIGGER immutable_counts BEFORE UPDATE OR DELETE ON physical_count_observations FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();

CREATE FUNCTION validate_population_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE total bigint; latest timestamptz; observation physical_count_observations;
BEGIN
  -- Serialize all ledger and observation writes for a pen, including direct SQL.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.pen_id::text, 0));
  PERFORM 1 FROM pens p JOIN zones z ON z.id=p.zone_id JOIN farms f ON f.id=z.farm_id
    WHERE p.id=NEW.pen_id AND p.organization_id=NEW.organization_id AND p.status='active' AND f.status='active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Active pen in this organization required' USING ERRCODE='23514'; END IF;
  SELECT COALESCE(sum(quantity),0), max(occurred_at) INTO total, latest FROM population_events WHERE pen_id=NEW.pen_id;
  IF NEW.occurred_at > clock_timestamp() OR NEW.occurred_at < latest THEN
    RAISE EXCEPTION 'Events must be chronological and cannot be in the future' USING ERRCODE='23514'; END IF;
  IF NEW.event_type='opening_balance' AND latest IS NOT NULL THEN
    RAISE EXCEPTION 'Opening balance must be the first event' USING ERRCODE='23514'; END IF;
  IF total + NEW.quantity < 0 OR total + NEW.quantity > 2147483647 THEN
    RAISE EXCEPTION 'Population must remain between zero and 2147483647' USING ERRCODE='23514'; END IF;
  IF NEW.event_type='reconciliation' THEN
    SELECT * INTO observation FROM physical_count_observations WHERE id=NEW.observation_id AND pen_id=NEW.pen_id AND organization_id=NEW.organization_id;
    IF NOT FOUND OR observation.observed_at < latest OR NEW.occurred_at <> observation.observed_at OR NEW.quantity <> observation.observed_count-total THEN
      RAISE EXCEPTION 'Reconciliation requires an unambiguous count at or after the latest event and its exact variance' USING ERRCODE='23514'; END IF;
  END IF;
  NEW.recorded_at := clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER validate_event BEFORE INSERT ON population_events FOR EACH ROW EXECUTE FUNCTION validate_population_event();

CREATE FUNCTION validate_physical_count() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.pen_id::text, 0));
  PERFORM 1 FROM pens p JOIN zones z ON z.id=p.zone_id JOIN farms f ON f.id=z.farm_id
    WHERE p.id=NEW.pen_id AND p.organization_id=NEW.organization_id AND p.status='active' AND f.status='active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Active pen in this organization required' USING ERRCODE='23514'; END IF;
  IF NEW.observed_at > clock_timestamp() THEN RAISE EXCEPTION 'Count cannot be in the future' USING ERRCODE='23514'; END IF;
  SELECT COALESCE(sum(quantity),0) INTO NEW.expected_at_recording FROM population_events WHERE pen_id=NEW.pen_id AND occurred_at <= NEW.observed_at;
  NEW.recorded_at := clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER validate_count BEFORE INSERT ON physical_count_observations FOR EACH ROW EXECUTE FUNCTION validate_physical_count();

-- Tenant context is set only by the server inside a transaction. Never grant these credentials to clients.
DO $$ DECLARE tbl text; BEGIN
  FOREACH tbl IN ARRAY ARRAY['organizations','farms','zones','pens','population_events','physical_count_observations'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('CREATE POLICY tenant_scope ON %I TO crest_app USING (%I = nullif(current_setting(''crest.organization_id'', true), '''')::uuid) WITH CHECK (%I = nullif(current_setting(''crest.organization_id'', true), '''')::uuid)', tbl, CASE WHEN tbl='organizations' THEN 'id' ELSE 'organization_id' END, CASE WHEN tbl='organizations' THEN 'id' ELSE 'organization_id' END);
  END LOOP;
END $$;
GRANT USAGE ON SCHEMA public TO crest_app;
GRANT SELECT ON organizations, farms, zones, pens, population_events, physical_count_observations TO crest_app;
GRANT INSERT ON farms, zones, pens, population_events, physical_count_observations TO crest_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO crest_app;
