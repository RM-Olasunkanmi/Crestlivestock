-- Composite scope keys make cross-farm and cross-zone references impossible.
ALTER TABLE zones ADD UNIQUE (organization_id, farm_id, id);
ALTER TABLE pens ADD UNIQUE (organization_id, zone_id, id);
CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
  farm_id uuid NOT NULL, zone_id uuid, pen_id uuid,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  instructions text NOT NULL DEFAULT '' CHECK (length(instructions)<=4000),
  task_type text NOT NULL CHECK (task_type IN ('inspection','feeding','water_check','health_check','sanitation','maintenance','livestock_count','mortality_check','environmental_check','sensor_check','general')),
  priority text NOT NULL CHECK (priority IN ('low','normal','high','urgent')),
  status text NOT NULL CHECK (status IN ('open','assigned','in_progress','blocked','completed','cancelled')),
  assigned_to_user_id uuid, created_by_user_id uuid NOT NULL, completed_by_user_id uuid,
  started_at timestamptz, completed_at timestamptz, cancelled_at timestamptz,
  cancellation_reason text, due_at timestamptz CHECK (isfinite(due_at)),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (organization_id,id),
  FOREIGN KEY (organization_id,farm_id) REFERENCES farms(organization_id,id),
  FOREIGN KEY (organization_id,farm_id,zone_id) REFERENCES zones(organization_id,farm_id,id),
  FOREIGN KEY (organization_id,zone_id,pen_id) REFERENCES pens(organization_id,zone_id,id),
  FOREIGN KEY (organization_id,assigned_to_user_id) REFERENCES organization_memberships(organization_id,user_id),
  FOREIGN KEY (organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
  FOREIGN KEY (organization_id,completed_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
  CHECK (pen_id IS NULL OR zone_id IS NOT NULL),
  CHECK ((status='open' AND assigned_to_user_id IS NULL) OR status='cancelled' OR (status<>'open' AND assigned_to_user_id IS NOT NULL)),
  CHECK ((status='completed') = (completed_at IS NOT NULL AND completed_by_user_id IS NOT NULL)),
  CHECK ((status='cancelled') = (cancelled_at IS NOT NULL AND length(trim(cancellation_reason))>0)),
  CHECK (status NOT IN ('in_progress','blocked','completed') OR started_at IS NOT NULL)
);
CREATE TABLE field_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
  farm_id uuid NOT NULL, zone_id uuid, pen_id uuid, task_id uuid,
  category text NOT NULL CHECK (category IN ('livestock_health','livestock_behaviour','mortality','feed','water','sanitation','environment','equipment','infrastructure','sensor','safety','general')),
  severity text CHECK (severity IN ('normal','concern','urgent')),
  note text NOT NULL CHECK (length(trim(note)) BETWEEN 1 AND 4000),
  observed_at timestamptz NOT NULL CHECK (isfinite(observed_at)), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_by_user_id uuid NOT NULL,
  FOREIGN KEY (organization_id,farm_id) REFERENCES farms(organization_id,id),
  FOREIGN KEY (organization_id,farm_id,zone_id) REFERENCES zones(organization_id,farm_id,id),
  FOREIGN KEY (organization_id,zone_id,pen_id) REFERENCES pens(organization_id,zone_id,id),
  FOREIGN KEY (organization_id,task_id) REFERENCES tasks(organization_id,id),
  FOREIGN KEY (organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
  CHECK (pen_id IS NULL OR zone_id IS NOT NULL)
);
CREATE TABLE task_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, organization_id uuid NOT NULL, task_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('created','assigned','updated','in_progress','blocked','completed','cancelled')),
  from_status text, to_status text NOT NULL, assigned_to_user_id uuid, note text NOT NULL DEFAULT '',
  created_by_user_id uuid NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (organization_id,task_id) REFERENCES tasks(organization_id,id),
  FOREIGN KEY (organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
  FOREIGN KEY (organization_id,assigned_to_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE INDEX tasks_work_queue ON tasks(organization_id,assigned_to_user_id,status,due_at);
CREATE INDEX tasks_management ON tasks(organization_id,farm_id,status,updated_at DESC);
CREATE INDEX field_observation_history ON field_observations(organization_id,task_id,observed_at,recorded_at,id);
CREATE INDEX task_event_history ON task_events(organization_id,task_id,id);

CREATE FUNCTION validate_task_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.status NOT IN ('open','assigned') THEN RAISE EXCEPTION 'Task must begin open or assigned' USING ERRCODE='23514'; END IF;
  ELSE
    IF ROW(NEW.organization_id,NEW.farm_id,NEW.zone_id,NEW.pen_id,NEW.created_by_user_id,NEW.created_at,NEW.id)
      IS DISTINCT FROM ROW(OLD.organization_id,OLD.farm_id,OLD.zone_id,OLD.pen_id,OLD.created_by_user_id,OLD.created_at,OLD.id) THEN
      RAISE EXCEPTION 'Task scope and provenance are immutable' USING ERRCODE='23514'; END IF;
    IF OLD.status IN ('completed','cancelled') THEN RAISE EXCEPTION 'Terminal task is immutable' USING ERRCODE='23514'; END IF;
    IF NEW.status<>OLD.status AND NOT (
      (OLD.status='open' AND NEW.status IN ('assigned','cancelled')) OR
      (OLD.status='assigned' AND NEW.status IN ('open','in_progress','cancelled')) OR
      (OLD.status='in_progress' AND NEW.status IN ('blocked','completed','cancelled')) OR
      (OLD.status='blocked' AND NEW.status IN ('in_progress','cancelled'))) THEN
      RAISE EXCEPTION 'Invalid task transition' USING ERRCODE='23514'; END IF;
    IF NEW.assigned_to_user_id IS DISTINCT FROM OLD.assigned_to_user_id AND OLD.status NOT IN ('open','assigned','blocked') THEN
      RAISE EXCEPTION 'Block work before reassigning it' USING ERRCODE='23514'; END IF;
  END IF;
  IF NEW.assigned_to_user_id IS NOT NULL AND (TG_OP='INSERT' OR NEW.assigned_to_user_id IS DISTINCT FROM OLD.assigned_to_user_id) THEN
    PERFORM 1 FROM organization_memberships WHERE organization_id=NEW.organization_id AND user_id=NEW.assigned_to_user_id AND status='active' AND role<>'viewer' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Assignee must be an active operational member' USING ERRCODE='23514'; END IF;
  END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER task_validation BEFORE INSERT OR UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION validate_task_change();
CREATE FUNCTION validate_field_observation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE linked tasks;
BEGIN
  IF NEW.observed_at>clock_timestamp() THEN RAISE EXCEPTION 'Observation cannot be in the future' USING ERRCODE='23514'; END IF;
  IF NEW.task_id IS NOT NULL THEN
    SELECT * INTO linked FROM tasks WHERE id=NEW.task_id AND organization_id=NEW.organization_id FOR SHARE;
    IF NOT FOUND OR ROW(NEW.farm_id,NEW.zone_id,NEW.pen_id) IS DISTINCT FROM ROW(linked.farm_id,linked.zone_id,linked.pen_id) THEN
      RAISE EXCEPTION 'Observation must match task scope' USING ERRCODE='23514'; END IF;
  END IF;
  NEW.recorded_at := clock_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER field_observation_validation BEFORE INSERT ON field_observations FOR EACH ROW EXECUTE FUNCTION validate_field_observation();
CREATE TRIGGER immutable_field_observations BEFORE UPDATE OR DELETE ON field_observations FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();
CREATE TRIGGER immutable_task_events BEFORE UPDATE OR DELETE ON task_events FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE field_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE field_observations FORCE ROW LEVEL SECURITY;
ALTER TABLE task_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON tasks TO crest_app USING (organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid) WITH CHECK (organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid);
CREATE POLICY tenant_scope ON field_observations TO crest_app USING (organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid) WITH CHECK (organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid);
CREATE POLICY tenant_scope ON task_events TO crest_app USING (organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid) WITH CHECK (organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid);
GRANT SELECT, INSERT, UPDATE ON tasks TO crest_app;
GRANT SELECT, INSERT ON field_observations, task_events TO crest_app;
GRANT USAGE ON SEQUENCE task_events_id_seq TO crest_app;
