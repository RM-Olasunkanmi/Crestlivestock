-- Closes a defense-in-depth gap found by docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md (High Finding H1):
-- population_events (and physical_count_observations, which shares the same "evidence.write"
-- capability and threat model) were previously role-gated only in TypeScript
-- (OperationScope/LivestockService.requireCapability). RLS already enforced tenant isolation
-- (001_foundation.sql tenant_scope) and farm scope (016_farm_product_profile_and_access.sql
-- farm_access), but nothing at the DB layer re-verified the inserting session's actual role, so a
-- raw SQL statement run as crest_app under a valid org/user session context — bypassing
-- LivestockService entirely — could insert population/count evidence regardless of the caller's
-- real membership role (e.g. a viewer).
--
-- This mirrors the existing crest_can_access_farm pattern (016) exactly: SECURITY DEFINER,
-- search_path pinned, permissive when crest.user_id is unset (the demo/seed internal path, which
-- never claims an authenticated user and is not reachable by any user-facing request), otherwise
-- requiring a live, active organization_memberships row whose role is independently looked up from
-- the database — never trusted from a client-supplied claim — and is one of the roles the
-- application's own capability matrix (`evidence.write` in src/domain/auth.ts) already grants this
-- action to: owner, manager, supervisor, field_worker. Viewer is excluded, matching the app layer.
--
-- Applied as an additional RESTRICTIVE policy scoped to INSERT only: population_events and
-- physical_count_observations are already append-only (immutable_events/immutable_counts triggers
-- from 001_foundation.sql reject UPDATE/DELETE for crest_app), so this policy cannot and does not
-- touch that guarantee. RESTRICTIVE policies AND together with the existing tenant_scope and
-- farm_access policies, so all three must independently pass.

CREATE FUNCTION crest_can_write_evidence(p_org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT p_org=nullif(current_setting('crest.organization_id',true),'')::uuid AND (
    nullif(current_setting('crest.user_id',true),'') IS NULL OR EXISTS(
      SELECT 1 FROM public.organization_memberships m WHERE m.organization_id=p_org
        AND m.user_id=nullif(current_setting('crest.user_id',true),'')::uuid AND m.status='active'
        AND m.role IN ('owner','manager','supervisor','field_worker')))
$$;
REVOKE ALL ON FUNCTION crest_can_write_evidence(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crest_can_write_evidence(uuid) TO crest_app;

CREATE POLICY evidence_capability ON population_events AS RESTRICTIVE FOR INSERT TO crest_app
  WITH CHECK (crest_can_write_evidence(organization_id));
CREATE POLICY evidence_capability ON physical_count_observations AS RESTRICTIVE FOR INSERT TO crest_app
  WITH CHECK (crest_can_write_evidence(organization_id));
