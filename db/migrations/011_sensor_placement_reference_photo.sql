-- Optional link from a sensor placement to a pen capture (reference photo), for the "locate a
-- device -> see a photo of where it is" workflow. Additive only: sensor_placements/pen_captures'
-- existing columns, RLS policies, and immutability triggers (migration 007) are unchanged.
--
-- A placement links to at most one capture (simplest defensible model: the same photo can already
-- be reused across many placements/sensors since the FK is many-to-one, so no separate association
-- table is needed). A photo is optional supporting evidence, never required -- reference_capture_id
-- stays nullable and every existing sensor/placement workflow is unaffected by this migration.
ALTER TABLE pen_captures ADD CONSTRAINT pen_captures_org_pen_capture_unique UNIQUE(organization_id,pen_id,capture_id);
ALTER TABLE sensor_placements ADD COLUMN reference_capture_id uuid;
-- Composite FK against (organization_id,pen_id,capture_id) -- not just capture_id -- so a capture
-- from a different pen or a different tenant can never be referenced, structurally, even if a
-- forged capture id from another pen were somehow submitted (defense in depth, matching the
-- organization_id-scoped FK pattern used everywhere else in this schema).
ALTER TABLE sensor_placements ADD CONSTRAINT sensor_placements_reference_capture_fk
  FOREIGN KEY(organization_id,pen_id,reference_capture_id) REFERENCES pen_captures(organization_id,pen_id,capture_id);
CREATE INDEX placement_reference_capture ON sensor_placements(reference_capture_id) WHERE reference_capture_id IS NOT NULL;
