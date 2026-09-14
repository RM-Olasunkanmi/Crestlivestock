-- Optional enrichment and explicit staff farm restrictions. Existing memberships retain their
-- existing organization-wide authorization until management deliberately restricts them.
ALTER TABLE farms ADD COLUMN livestock_species text[] NOT NULL DEFAULT '{}',
  ADD COLUMN setup_payload jsonb,
  ADD COLUMN automation_level text NOT NULL DEFAULT 'MANUAL' CHECK(automation_level IN ('MANUAL','ASSISTED','AUTOMATED'));
GRANT UPDATE(country,admin_region,admin_district,locality,livestock_species,automation_level,updated_at) ON farms TO crest_app;
ALTER TABLE organization_memberships ADD COLUMN farm_restricted boolean NOT NULL DEFAULT false;
CREATE TABLE farm_member_access (
  organization_id uuid NOT NULL, user_id uuid NOT NULL, farm_id uuid NOT NULL,
  granted_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(organization_id,user_id,farm_id),
  FOREIGN KEY(organization_id,user_id) REFERENCES organization_memberships(organization_id,user_id),
  FOREIGN KEY(organization_id,farm_id) REFERENCES farms(organization_id,id),
  FOREIGN KEY(organization_id,granted_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
ALTER TABLE farm_member_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE farm_member_access FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON farm_member_access TO crest_app USING(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid) WITH CHECK(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid);
GRANT SELECT,INSERT,DELETE ON farm_member_access TO crest_app;
-- Server-mediated identity, exactly like organization context. Never expose runtime credentials.
CREATE FUNCTION crest_can_access_farm(p_org uuid,p_farm uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT p_org=nullif(current_setting('crest.organization_id',true),'')::uuid AND (
   nullif(current_setting('crest.user_id',true),'') IS NULL OR EXISTS(
     SELECT 1 FROM public.organization_memberships m WHERE m.organization_id=p_org
       AND m.user_id=nullif(current_setting('crest.user_id',true),'')::uuid AND m.status='active'
       AND (m.role IN ('owner','manager') OR NOT m.farm_restricted OR EXISTS(
         SELECT 1 FROM public.farm_member_access a WHERE a.organization_id=p_org AND a.user_id=m.user_id AND a.farm_id=p_farm))))
$$;
REVOKE ALL ON FUNCTION crest_can_access_farm(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crest_can_access_farm(uuid,uuid) TO crest_app;
CREATE POLICY farm_access ON farms AS RESTRICTIVE TO crest_app USING(crest_can_access_farm(organization_id,id)) WITH CHECK(crest_can_access_farm(organization_id,id));
DO $$ DECLARE tbl text; BEGIN
 FOREACH tbl IN ARRAY ARRAY['zones','tasks','field_observations','production_cycles','economic_records','sensor_devices','farm_geo_features'] LOOP
  EXECUTE format('CREATE POLICY farm_access ON %I AS RESTRICTIVE TO crest_app USING(crest_can_access_farm(organization_id,farm_id)) WITH CHECK(crest_can_access_farm(organization_id,farm_id))',tbl);
 END LOOP;
END $$;
CREATE POLICY farm_access ON pens AS RESTRICTIVE TO crest_app USING(EXISTS(SELECT 1 FROM zones z WHERE z.id=zone_id)) WITH CHECK(EXISTS(SELECT 1 FROM zones z WHERE z.id=zone_id));
DO $$ DECLARE tbl text; BEGIN
 FOREACH tbl IN ARRAY ARRAY['population_events','physical_count_observations','pen_layouts','sensor_placements','pen_captures'] LOOP
  EXECUTE format('CREATE POLICY farm_access ON %I AS RESTRICTIVE TO crest_app USING(EXISTS(SELECT 1 FROM pens p WHERE p.id=pen_id)) WITH CHECK(EXISTS(SELECT 1 FROM pens p WHERE p.id=pen_id))',tbl);
 END LOOP;
 FOREACH tbl IN ARRAY ARRAY['sensor_channels','sensor_readings'] LOOP
  EXECUTE format('CREATE POLICY farm_access ON %I AS RESTRICTIVE TO crest_app USING(EXISTS(SELECT 1 FROM sensor_devices s WHERE s.id=sensor_id)) WITH CHECK(EXISTS(SELECT 1 FROM sensor_devices s WHERE s.id=sensor_id))',tbl);
 END LOOP;
 FOREACH tbl IN ARRAY ARRAY['task_events','task_sensor_links'] LOOP
  EXECUTE format('CREATE POLICY farm_access ON %I AS RESTRICTIVE TO crest_app USING(EXISTS(SELECT 1 FROM tasks t WHERE t.id=task_id)) WITH CHECK(EXISTS(SELECT 1 FROM tasks t WHERE t.id=task_id))',tbl);
 END LOOP;
END $$;
