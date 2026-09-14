import { countSchema, eventSchema, farmSchema, idSchema, penSchema, zoneSchema, type EventType } from "../domain/population";
import { canManageMembership, inviteSchema, membershipUpdateSchema, roleHasCapability, type Capability, type Role } from "../domain/auth";
import type { Database, Sql } from "./database";

export type Entity = { id: string; name: string; code: string; organization_id: string };
export type Farm = Entity & { status: string; description: string | null; country: string | null; admin_region: string | null; admin_district: string | null; locality: string | null; livestock_species: string[]; automation_level: string };
export type Zone = Entity & { farm_id: string; description: string | null };
export type Pen = Entity & { zone_id: string; species: string; capacity: number | null; status: string };
export type PopulationEvent = { id: string; sequence: string; event_type: EventType; quantity: number; occurred_at: Date; recorded_at: Date; note: string | null; source: string; observation_id: string | null; created_by_user_id: string | null };
export type PhysicalCount = { id: string; observed_count: number; expected_at_recording: string; ledger_sequence_at_recording: string; observed_at: Date; recorded_at: Date; note: string | null; source: string; created_by_user_id: string | null };
export type MembershipRow = { id: string; user_id: string; email: string; role: Role; status: string };

export class DomainError extends Error {}
export class AuthorizationError extends Error {}
export class LivestockService {
  // actorUserId/actorRole are set only by the authenticated server boundary (src/server/auth.ts).
  // They are never accepted from form input. The demo path and internal callers (seed script,
  // migrations tests) leave both undefined: no capability check runs, and evidence stays honestly
  // unattributed, matching pre-authentication behavior exactly for that path. Any caller that does
  // supply actorRole gets enforcement inside this class itself, not only at the UI/action layer,
  // so a bypassed or forged action handler still cannot write outside its role's capabilities.
  constructor(private db: Database, private organizationId: string, private actorUserId?: string, private actorRole?: Role) { idSchema.parse(organizationId); }
  private requireCapability(capability: Capability) {
    if (this.actorRole && !roleHasCapability(this.actorRole, capability)) throw new AuthorizationError(`Role '${this.actorRole}' cannot perform this action`);
  }
  async scoped<T>(work: (sql: Sql) => Promise<T>, snapshot = false): Promise<T> {
    return this.db.transaction(async tx => {
      if (snapshot) await tx.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await tx.query("SET LOCAL ROLE crest_app");
      await tx.query("SELECT set_config('crest.organization_id', $1, true)", [this.organizationId]);
      await tx.query("SELECT set_config('crest.user_id', $1, true)", [this.actorUserId ?? ""]);
      if (this.actorUserId) {
        const [member] = await tx.query<{role:Role}>(`SELECT role FROM organization_memberships WHERE organization_id=$1 AND user_id=$2 AND status='active'${snapshot ? '' : ' FOR SHARE'}`, [this.organizationId,this.actorUserId]);
        if (!member || member.role !== this.actorRole) throw new AuthorizationError("Membership changed or is no longer active. Refresh before continuing.");
      }
      return work(tx);
    });
  }
  async farms() { return this.scoped(tx => tx.query<Farm>("SELECT * FROM farms ORDER BY name")); }
  async farm(id: string) {
    idSchema.parse(id);
    return this.scoped(async tx => {
      const [farm] = await tx.query<Farm>("SELECT * FROM farms WHERE id=$1", [id]);
      if (!farm) throw new DomainError("Farm not found in this organization");
      return { farm, zones: await tx.query<Zone>("SELECT * FROM zones WHERE farm_id=$1 ORDER BY name", [id]) };
    });
  }
  async zone(id: string) {
    idSchema.parse(id);
    return this.scoped(async tx => {
      const [zone] = await tx.query<Zone>("SELECT * FROM zones WHERE id=$1", [id]);
      if (!zone) throw new DomainError("Zone not found in this organization");
      const [farm] = await tx.query<Farm>("SELECT * FROM farms WHERE id=$1", [zone.farm_id]);
      return { zone, farm, pens: await tx.query<Pen>("SELECT * FROM pens WHERE zone_id=$1 ORDER BY name", [id]) };
    });
  }
  async pen(id: string) {
    idSchema.parse(id);
    return this.scoped(async tx => {
      const [pen] = await tx.query<Pen>("SELECT * FROM pens WHERE id=$1", [id]);
      if (!pen) throw new DomainError("Pen not found in this organization");
      const [zone] = await tx.query<Zone>("SELECT * FROM zones WHERE id=$1", [pen.zone_id]);
      const [farm] = await tx.query<Farm>("SELECT * FROM farms WHERE id=$1", [zone.farm_id]);
      const [total] = await tx.query<{ expected: string }>("SELECT COALESCE(sum(quantity),0)::text AS expected FROM population_events WHERE pen_id=$1", [id]);
      return {
        pen, zone, farm, expected: Number(total.expected),
        events: await tx.query<PopulationEvent>("SELECT * FROM population_events WHERE pen_id=$1 ORDER BY occurred_at DESC, sequence DESC LIMIT 50", [id]),
        counts: await tx.query<PhysicalCount>("SELECT * FROM physical_count_observations WHERE pen_id=$1 ORDER BY observed_at DESC, recorded_at DESC, id DESC LIMIT 50", [id]),
      };
    }, true);
  }
  async createFarm(input: unknown) {
    this.requireCapability("hierarchy.write");
    const v = farmSchema.parse(input);
    return this.scoped(async tx => (await tx.query<Farm>("INSERT INTO farms(organization_id,name,code,description,status,country,admin_region,admin_district,locality,created_by_user_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *", [this.organizationId,v.name,v.code,v.description ?? null,v.status,v.country ?? null,v.adminRegion ?? null,v.adminDistrict ?? null,v.locality ?? null,this.actorUserId ?? null]))[0]);
  }
  async createZone(input: unknown) {
    this.requireCapability("hierarchy.write");
    const v = zoneSchema.parse(input);
    return this.scoped(async tx => (await tx.query<Zone>("INSERT INTO zones(organization_id,farm_id,name,code,description,created_by_user_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *", [this.organizationId,v.farmId,v.name,v.code,v.description ?? null,this.actorUserId ?? null]))[0]);
  }
  async createPen(input: unknown) {
    this.requireCapability("hierarchy.write");
    const v = penSchema.parse(input);
    return this.scoped(async tx => (await tx.query<Pen>("INSERT INTO pens(organization_id,zone_id,name,code,capacity,species,status,created_by_user_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *", [this.organizationId,v.zoneId,v.name,v.code,v.capacity ?? null,v.species,v.status,this.actorUserId ?? null]))[0]);
  }
  private async lockPen(tx: Sql, penId: string) {
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [penId]);
    const [pen] = await tx.query<Pen>("SELECT * FROM pens WHERE id=$1", [penId]);
    if (!pen) throw new DomainError("Pen not found in this organization");
  }
  async recordEvent(input: unknown) {
    this.requireCapability("evidence.write");
    const v = eventSchema.parse(input);
    return this.scoped(async tx => {
      await this.lockPen(tx, v.penId);
      // Stable request UUID is a retry key. A changed payload must never silently succeed.
      const [previous] = await tx.query<PopulationEvent & { pen_id: string }>("SELECT * FROM population_events WHERE id=$1", [v.id]);
      if (previous) {
        if (previous.pen_id !== v.penId || previous.event_type !== v.eventType || previous.quantity !== v.quantity || new Date(previous.occurred_at).getTime() !== Date.parse(v.occurredAt) || previous.note !== (v.note ?? null) || previous.source !== v.source || previous.observation_id !== (v.observationId ?? null)) throw new DomainError("Request ID already used with a different event");
        return previous;
      }
      return (await tx.query<PopulationEvent>("INSERT INTO population_events(id,organization_id,pen_id,event_type,quantity,occurred_at,note,source,observation_id,created_by_user_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *", [v.id,this.organizationId,v.penId,v.eventType,v.quantity,v.occurredAt,v.note ?? null,v.source,v.observationId ?? null,this.actorUserId ?? null]))[0];
    });
  }
  async recordCount(input: unknown) {
    this.requireCapability("evidence.write");
    const v = countSchema.parse(input);
    return this.scoped(async tx => {
      await this.lockPen(tx, v.penId);
      const [previous] = await tx.query<PhysicalCount & { pen_id: string }>("SELECT * FROM physical_count_observations WHERE id=$1", [v.id]);
      if (previous) {
        if (previous.pen_id !== v.penId || previous.observed_count !== v.observedCount || new Date(previous.observed_at).getTime() !== Date.parse(v.observedAt) || previous.note !== (v.note ?? null) || previous.source !== v.source) throw new DomainError("Request ID already used with a different count");
        return previous;
      }
      return (await tx.query<PhysicalCount>("INSERT INTO physical_count_observations(id,organization_id,pen_id,observed_count,expected_at_recording,observed_at,note,source,created_by_user_id) VALUES ($1,$2,$3,$4,0,$5,$6,$7,$8) RETURNING *", [v.id,this.organizationId,v.penId,v.observedCount,v.observedAt,v.note ?? null,v.source,this.actorUserId ?? null]))[0];
    });
  }

  async listMembers() {
    return this.scoped(tx => tx.query<MembershipRow>(
      "SELECT m.id, m.user_id, u.email, m.role, m.status FROM organization_memberships m JOIN users u ON u.id=m.user_id WHERE m.organization_id=$1 ORDER BY u.email",
      [this.organizationId],
    ));
  }
  // Caller authorization (who may invite/manage whom) is checked by requireCapability plus
  // canManageMembership in the server-action boundary before this is called; this method still
  // re-validates target-role authority so it is never safe to call with an unchecked actingRole.
  async invite(input: unknown, actingRole: Role) {
    this.requireCapability("membership.manage");
    actingRole = this.actorRole ?? actingRole;
    const v = inviteSchema.parse(input);
    if (!canManageMembership(actingRole, v.role)) throw new DomainError(`Role '${actingRole}' cannot assign role '${v.role}'`);
    return this.scoped(async tx => {
      const [user] = await tx.query<{ id: string }>("SELECT id FROM users WHERE email=$1", [v.email]);
      if (!user) throw new DomainError("No account exists yet for this email. They must sign up first.");
      const [existing] = await tx.query<{ id: string }>("SELECT id FROM organization_memberships WHERE organization_id=$1 AND user_id=$2", [this.organizationId, user.id]);
      if (existing) throw new DomainError("This person is already a member of the organization");
      return (await tx.query<MembershipRow & { organization_id: string }>(
        "INSERT INTO organization_memberships(organization_id,user_id,role,status) VALUES ($1,$2,$3,'active') RETURNING id,user_id,role,status,organization_id",
        [this.organizationId, user.id, v.role],
      ))[0];
    });
  }
  async updateMembership(input: unknown, actingRole: Role, actingUserId: string) {
    this.requireCapability("membership.manage");
    actingRole = this.actorRole ?? actingRole;
    actingUserId = this.actorUserId ?? actingUserId;
    const v = membershipUpdateSchema.parse(input);
    return this.scoped(async tx => {
      const [target] = await tx.query<{ id: string; user_id: string; role: Role; status: string }>("SELECT id,user_id,role,status FROM organization_memberships WHERE id=$1", [v.membershipId]);
      if (!target) throw new DomainError("Membership not found in this organization");
      if (target.user_id === actingUserId) throw new DomainError("Cannot change your own membership");
      if (!canManageMembership(actingRole, target.role)) throw new DomainError(`Role '${actingRole}' cannot manage a '${target.role}' member`);
      if (v.role && !canManageMembership(actingRole, v.role)) throw new DomainError(`Role '${actingRole}' cannot assign role '${v.role}'`);
      const role = v.role ?? target.role; const status = v.status ?? target.status;
      return (await tx.query<MembershipRow>("UPDATE organization_memberships SET role=$1,status=$2,updated_at=now() WHERE id=$3 RETURNING id,user_id,role,status", [role, status, v.membershipId]))[0];
    });
  }
}
