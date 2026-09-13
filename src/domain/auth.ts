import { z } from "zod";

export const roles = ["owner", "manager", "supervisor", "field_worker", "viewer"] as const;
export type Role = typeof roles[number];
export const membershipStatuses = ["active", "invited", "suspended", "revoked"] as const;
export type MembershipStatus = typeof membershipStatuses[number];

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z.string().min(10).max(200);
export const orgNameSchema = z.string().trim().min(1).max(120);
export const orgSlugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(2).max(60);

export const signupSchema = z.object({
  email: emailSchema, password: passwordSchema,
  organizationName: orgNameSchema, organizationSlug: orgSlugSchema,
}).strict();
export const loginSchema = z.object({ email: emailSchema, password: passwordSchema }).strict();
export const passwordResetRequestSchema = z.object({ email: emailSchema }).strict();
export const passwordResetSchema = z.object({ token: z.string().trim().min(20).max(200), password: passwordSchema }).strict();
export const inviteSchema = z.object({ email: emailSchema, role: z.enum(roles) }).strict();
export const membershipUpdateSchema = z.object({
  membershipId: z.uuid(), role: z.enum(roles).optional(), status: z.enum(membershipStatuses).optional(),
}).strict().refine(v => v.role || v.status, "Provide a role or status change");

// Explicit capability matrix. Deliberately small and enumerable rather than a generalized
// permission engine: every write path checks one of these named capabilities against the
// caller's freshly re-verified membership role, never a role cached from an earlier request.
export type Capability =
  | "cycle.manage" | "economics.read" | "economics.write" | "sensor.manage" | "sensor.ingest" | "spatial.manage"
  | "hierarchy.write"       // create/edit farms, zones, pens
  | "evidence.write"        // record population events and physical counts
  | "membership.manage"    // invite, change role, suspend, revoke members
  | "task.read_all" | "task.create" | "task.assign" | "task.update" | "task.perform" | "task.override" | "observation.write";

const capabilityRoles: Record<Capability, readonly Role[]> = {
  "cycle.manage": ["owner", "manager", "supervisor"],
  "economics.read": ["owner", "manager"],
  "economics.write": ["owner", "manager"],
  "sensor.manage": ["owner", "manager", "supervisor"],
  "sensor.ingest": ["owner", "manager", "supervisor"],
  "spatial.manage": ["owner", "manager", "supervisor"],
  "hierarchy.write": ["owner", "manager"],
  "evidence.write": ["owner", "manager", "supervisor", "field_worker"],
  "membership.manage": ["owner", "manager"],
  "task.create": ["owner", "manager", "supervisor"],
  "task.read_all": ["owner", "manager", "supervisor", "viewer"],
  "task.assign": ["owner", "manager", "supervisor"],
  "task.update": ["owner", "manager", "supervisor"],
  "task.perform": ["owner", "manager", "supervisor", "field_worker"],
  "task.override": ["owner", "manager", "supervisor"],
  "observation.write": ["owner", "manager", "supervisor", "field_worker"],
};

export function roleHasCapability(role: Role, capability: Capability): boolean {
  return capabilityRoles[capability].includes(role);
}

// A manager may manage supervisor/field_worker/viewer members but not owners or other managers,
// so one manager cannot elevate themselves or demote/remove the org's ownership tier.
export function canManageMembership(actingRole: Role, targetRole: Role): boolean {
  if (actingRole === "owner") return true;
  if (actingRole === "manager") return targetRole !== "owner" && targetRole !== "manager";
  return false;
}
