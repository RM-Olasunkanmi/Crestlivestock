import { redirect } from "next/navigation";
import { database } from "./database";
import { LivestockService, type Farm } from "./livestock";
import { TaskService } from "./tasks";
import { currentUser, requireMembership, serviceFor, type Membership } from "./auth";
import type { Role } from "../domain/auth";

export type ResolvedContext = { service: LivestockService; role: Role; membership: Membership };

// The one place application routes/actions call to get a tenant-scoped service. It never trusts
// a browser-supplied organization id: an authenticated caller's organization comes from their
// signed session cookie, and is re-verified against a live, active membership row on every call.
// There is no unauthenticated fallback: a signed-out caller is always sent to /login. (The
// CREST_DEMO_MODE=true synthetic organization created by scripts/seed.ts still exists in the
// database for internal/test seeding — see src/server/seed.ts — but no route serves it to a
// signed-out visitor.)
export async function resolveContext(): Promise<ResolvedContext> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/organizations");
  let membership: Membership;
  try { membership = await requireMembership(user.organizationId); }
  catch { redirect("/organizations"); }
  return { service: serviceFor(membership), role: membership.role, membership };
}

// Tasks and field observations require a real, individually-attributable actor (assignment,
// completion and observation authorship all name a specific user) so, unlike resolveContext,
// this has no unauthenticated DEMO fallback: signed-out visitors and the DEMO organization are
// redirected to sign in / pick an organization rather than silently getting an empty task list.
export async function resolveTaskContext(): Promise<{ service: TaskService; membership: Membership }> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/organizations");
  let membership: Membership;
  try { membership = await requireMembership(user.organizationId); }
  catch { redirect("/organizations"); }
  return { service: new TaskService(database(), membership.organizationId, membership.userId), membership };
}

// The single place a browser-supplied `?farm=` query value becomes a trusted farm scope. It is
// never passed straight into a service filter: this re-resolves the id through LivestockService,
// which re-checks organization membership on every call and only returns rows belonging to the
// caller's own organization (RLS + explicit WHERE). A malformed id, a farm from another
// organization, or a farm that no longer exists all resolve the same way -- silently to `null`,
// which every farm-scoped page treats as "All farms" rather than surfacing an error for what is,
// from the caller's side, indistinguishable from a stale bookmark or a tampered link.
export async function resolveFarmScope(service: LivestockService, rawFarmId: string | undefined | null): Promise<Farm | null> {
  if (!rawFarmId) return null;
  try { return (await service.farm(rawFarmId)).farm; }
  catch { return null; }
}
