CREATE TABLE integration_sources (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, provider text NOT NULL CHECK(provider IN ('survey123','crest_track','api','import')),
 connection_name text NOT NULL CHECK(length(trim(connection_name)) BETWEEN 1 AND 120), external_identifier text NOT NULL CHECK(length(trim(external_identifier)) BETWEEN 1 AND 200),
 enabled boolean NOT NULL DEFAULT true, created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(organization_id,id), UNIQUE(organization_id,provider,external_identifier),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE TABLE integration_farm_mappings (
 organization_id uuid NOT NULL, source_id uuid NOT NULL, external_farm_reference text NOT NULL CHECK(length(trim(external_farm_reference)) BETWEEN 1 AND 200), farm_id uuid NOT NULL,
 created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(source_id,external_farm_reference),
 FOREIGN KEY(organization_id,source_id) REFERENCES integration_sources(organization_id,id),
 FOREIGN KEY(organization_id,farm_id) REFERENCES farms(organization_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE TABLE integration_inbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, source_id uuid NOT NULL, farm_id uuid NOT NULL,
 external_event_id text NOT NULL CHECK(length(trim(external_event_id)) BETWEEN 1 AND 200), event_type text NOT NULL,
 occurred_at timestamptz NOT NULL CHECK(isfinite(occurred_at)), received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 envelope jsonb NOT NULL CHECK(octet_length(envelope::text)<=262144), payload_hash text NOT NULL,
 created_by_user_id uuid NOT NULL, UNIQUE(source_id,external_event_id),
 FOREIGN KEY(organization_id,source_id) REFERENCES integration_sources(organization_id,id),
 FOREIGN KEY(organization_id,farm_id) REFERENCES farms(organization_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE INDEX integration_inbox_queue ON integration_inbox(organization_id,source_id,received_at DESC);
DO $$ DECLARE tbl text; BEGIN
 FOREACH tbl IN ARRAY ARRAY['integration_sources','integration_farm_mappings','integration_inbox'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',tbl); EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',tbl);
  EXECUTE format('CREATE POLICY tenant_scope ON %I TO crest_app USING(organization_id=nullif(current_setting(''crest.organization_id'',true),'''')::uuid) WITH CHECK(organization_id=nullif(current_setting(''crest.organization_id'',true),'''')::uuid)',tbl);
  EXECUTE format('GRANT SELECT,INSERT ON %I TO crest_app',tbl);
 END LOOP;
END $$;
GRANT UPDATE(enabled) ON integration_sources TO crest_app;
CREATE POLICY farm_access ON integration_inbox AS RESTRICTIVE TO crest_app USING(crest_can_access_farm(organization_id,farm_id)) WITH CHECK(crest_can_access_farm(organization_id,farm_id));
CREATE POLICY farm_access ON integration_farm_mappings AS RESTRICTIVE TO crest_app USING(crest_can_access_farm(organization_id,farm_id)) WITH CHECK(crest_can_access_farm(organization_id,farm_id));
CREATE TRIGGER immutable_inbox BEFORE UPDATE OR DELETE ON integration_inbox FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();
CREATE FUNCTION resolve_integration_route(p_id uuid) RETURNS TABLE(organization_id uuid,provider text,created_by_user_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$ SELECT organization_id,provider,created_by_user_id FROM public.integration_sources WHERE id=p_id AND enabled $$;
REVOKE ALL ON FUNCTION resolve_integration_route(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_integration_route(uuid) TO crest_app;
