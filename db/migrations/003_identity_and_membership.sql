-- Identity and organization membership. Authentication itself (password verification, session
-- issuance) happens in the application server; this migration only stores verified identity and
-- membership facts and enforces that database access still requires an explicit tenant context.
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND length(email) <= 254),
  password_hash text NOT NULL CHECK (length(password_hash) > 0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE organization_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  user_id uuid NOT NULL REFERENCES users(id),
  role text NOT NULL CHECK (role IN ('owner','manager','supervisor','field_worker','viewer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','suspended','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id), UNIQUE (organization_id, user_id)
);
CREATE INDEX memberships_by_user ON organization_memberships(user_id, status);

-- Actor attribution. Nullable: pre-existing synthetic/demo evidence stays honestly unattributed.
ALTER TABLE farms ADD COLUMN created_by_user_id uuid REFERENCES users(id);
ALTER TABLE zones ADD COLUMN created_by_user_id uuid REFERENCES users(id);
ALTER TABLE pens ADD COLUMN created_by_user_id uuid REFERENCES users(id);
ALTER TABLE population_events ADD COLUMN created_by_user_id uuid REFERENCES users(id);
ALTER TABLE physical_count_observations ADD COLUMN created_by_user_id uuid REFERENCES users(id);

ALTER TABLE organization_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON organization_memberships TO crest_app
  USING (organization_id = nullif(current_setting('crest.organization_id', true), '')::uuid)
  WITH CHECK (organization_id = nullif(current_setting('crest.organization_id', true), '')::uuid);

GRANT SELECT, INSERT ON users TO crest_app;
GRANT SELECT, INSERT, UPDATE ON organization_memberships TO crest_app;

-- Signup bootstrap: no organization context exists yet for the new organization's own RLS check,
-- so this narrow SECURITY DEFINER function performs the org + owner-membership insert atomically.
-- Owner must have BYPASSRLS (migration/admin role); the runtime role never gets that privilege.
CREATE FUNCTION create_organization_with_owner(p_name text, p_slug text, p_owner_user_id uuid) RETURNS uuid
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE new_org_id uuid;
BEGIN
  INSERT INTO organizations(name, slug, is_demo) VALUES (p_name, p_slug, false) RETURNING id INTO new_org_id;
  INSERT INTO organization_memberships(organization_id, user_id, role, status) VALUES (new_org_id, p_owner_user_id, 'owner', 'active');
  RETURN new_org_id;
END $$;
REVOKE ALL ON FUNCTION create_organization_with_owner(text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_organization_with_owner(text, text, uuid) TO crest_app;

-- Used once at login, before any organization context is known: lists every organization the
-- user actively/invited/suspended/revoked belongs to, so the server can pick or reject a target.
CREATE FUNCTION resolve_user_memberships(p_user_id uuid)
  RETURNS TABLE(organization_id uuid, organization_name text, organization_slug text, role text, status text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT m.organization_id, o.name, o.slug, m.role, m.status
  FROM organization_memberships m JOIN organizations o ON o.id = m.organization_id
  WHERE m.user_id = p_user_id ORDER BY o.name
$$;
REVOKE ALL ON FUNCTION resolve_user_memberships(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_user_memberships(uuid) TO crest_app;

-- Re-verified on every request that trusts a session's remembered organization selection. Never
-- trust a client-supplied organization id or a role cached from an earlier request.
CREATE FUNCTION resolve_active_membership(p_user_id uuid, p_organization_id uuid) RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT role FROM organization_memberships
  WHERE user_id = p_user_id AND organization_id = p_organization_id AND status = 'active'
$$;
REVOKE ALL ON FUNCTION resolve_active_membership(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_active_membership(uuid, uuid) TO crest_app;
-- No RLS is enabled on `users`: it holds no tenant data, only global identity, and only the
-- trusted server (never a browser) ever queries it. The direct SELECT/INSERT grants above suffice.
