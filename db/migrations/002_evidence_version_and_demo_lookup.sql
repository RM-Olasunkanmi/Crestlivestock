-- Legacy observations remain intact. Their zero version requires a fresh count to reconcile.
ALTER TABLE physical_count_observations ADD COLUMN ledger_sequence_at_recording bigint NOT NULL DEFAULT 0 CHECK (ledger_sequence_at_recording >= 0);

CREATE FUNCTION capture_count_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.pen_id::text, 0));
  SELECT COALESCE(max(sequence),0) INTO NEW.ledger_sequence_at_recording FROM population_events WHERE pen_id=NEW.pen_id;
  RETURN NEW;
END $$;
CREATE TRIGGER capture_count_version BEFORE INSERT ON physical_count_observations FOR EACH ROW EXECUTE FUNCTION capture_count_version();

CREATE FUNCTION verify_reconciliation_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE count_version bigint; ledger_version bigint;
BEGIN
  IF NEW.event_type='reconciliation' THEN
    SELECT ledger_sequence_at_recording INTO count_version FROM physical_count_observations WHERE id=NEW.observation_id AND pen_id=NEW.pen_id;
    SELECT COALESCE(max(sequence),0) INTO ledger_version FROM population_events WHERE pen_id=NEW.pen_id;
    IF count_version IS DISTINCT FROM ledger_version THEN
      RAISE EXCEPTION 'Ledger changed since this count was recorded; record fresh evidence' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
-- Alphabetical trigger order: validate_event locks the pen before this check.
CREATE TRIGGER verify_reconciliation_version BEFORE INSERT ON population_events FOR EACH ROW EXECUTE FUNCTION verify_reconciliation_version();

-- Narrow bootstrap lookup, not an authentication function. Only DEMO IDs are returned.
-- Migration owner must have BYPASSRLS; the runtime login must not.
CREATE FUNCTION resolve_demo_organization(requested_slug text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$ SELECT id FROM public.organizations WHERE slug=requested_slug AND is_demo=true $$;
REVOKE ALL ON FUNCTION resolve_demo_organization(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_demo_organization(text) TO crest_app;
