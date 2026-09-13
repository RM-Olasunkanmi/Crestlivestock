CREATE TABLE economic_records (
  id uuid PRIMARY KEY, organization_id uuid NOT NULL, farm_id uuid NOT NULL, zone_id uuid, pen_id uuid, cycle_id uuid,
  kind text NOT NULL CHECK(kind IN ('expense','revenue')), category text NOT NULL CHECK(category ~ '^[a-z][a-z0-9_]{0,63}$'),
  amount numeric(18,2) NOT NULL CHECK(amount>0 AND amount<'Infinity'::numeric),
  currency text NOT NULL CHECK(currency IN ('USD','EUR','GBP','NGN','KES','ZAR','GHS','UGX','TZS')),
  quantity numeric(18,4) CHECK(quantity>0 AND quantity<'Infinity'::numeric), unit text CHECK(length(trim(unit)) BETWEEN 1 AND 40),
  description text NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 2000), occurred_at timestamptz NOT NULL CHECK(isfinite(occurred_at)),
  reverses_id uuid UNIQUE, created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(organization_id,id),
  FOREIGN KEY(organization_id,farm_id) REFERENCES farms(organization_id,id),
  FOREIGN KEY(organization_id,farm_id,zone_id) REFERENCES zones(organization_id,farm_id,id),
  FOREIGN KEY(organization_id,zone_id,pen_id) REFERENCES pens(organization_id,zone_id,id),
  FOREIGN KEY(organization_id,farm_id,cycle_id) REFERENCES production_cycles(organization_id,farm_id,id),
  FOREIGN KEY(organization_id,reverses_id) REFERENCES economic_records(organization_id,id),
  FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
  CHECK(pen_id IS NULL OR zone_id IS NOT NULL), CHECK((quantity IS NULL)=(unit IS NULL))
);
CREATE INDEX economics_summary ON economic_records(organization_id,occurred_at,kind);
CREATE INDEX economics_cycle ON economic_records(organization_id,cycle_id);
CREATE FUNCTION validate_economic_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prior economic_records; c production_cycles; chosen text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text,6));
  SELECT currency INTO chosen FROM economic_records WHERE organization_id=NEW.organization_id LIMIT 1;
  IF chosen IS NOT NULL AND chosen<>NEW.currency THEN RAISE EXCEPTION 'Organization ledger currency is fixed by its first entry' USING ERRCODE='23514'; END IF;
  IF NEW.occurred_at>clock_timestamp() THEN RAISE EXCEPTION 'Economic evidence cannot be future dated' USING ERRCODE='23514'; END IF;
  IF NEW.cycle_id IS NOT NULL THEN
    SELECT * INTO c FROM production_cycles WHERE id=NEW.cycle_id AND organization_id=NEW.organization_id;
    IF NOT FOUND OR c.farm_id<>NEW.farm_id OR (c.zone_id IS NOT NULL AND c.zone_id IS DISTINCT FROM NEW.zone_id) OR (c.pen_id IS NOT NULL AND c.pen_id IS DISTINCT FROM NEW.pen_id) THEN
      RAISE EXCEPTION 'Economic scope must fall within its cycle' USING ERRCODE='23514'; END IF;
  END IF;
  IF NEW.reverses_id IS NOT NULL THEN
    SELECT * INTO prior FROM economic_records WHERE id=NEW.reverses_id AND organization_id=NEW.organization_id;
    IF NOT FOUND OR prior.reverses_id IS NOT NULL OR NEW.occurred_at<prior.occurred_at OR
      ROW(NEW.farm_id,NEW.zone_id,NEW.pen_id,NEW.cycle_id,NEW.kind,NEW.category,NEW.amount,NEW.currency,NEW.quantity,NEW.unit)
      IS DISTINCT FROM ROW(prior.farm_id,prior.zone_id,prior.pen_id,prior.cycle_id,prior.kind,prior.category,prior.amount,prior.currency,prior.quantity,prior.unit) THEN
      RAISE EXCEPTION 'Reversal must exactly offset an original entry' USING ERRCODE='23514'; END IF;
  END IF;
  NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE TRIGGER economics_validation BEFORE INSERT ON economic_records FOR EACH ROW EXECUTE FUNCTION validate_economic_record();
CREATE TRIGGER immutable_economics BEFORE UPDATE OR DELETE ON economic_records FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();
ALTER TABLE economic_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE economic_records FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON economic_records TO crest_app USING(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid) WITH CHECK(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid);
GRANT SELECT,INSERT ON economic_records TO crest_app;
