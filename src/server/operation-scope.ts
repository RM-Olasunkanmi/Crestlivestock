import { z } from "zod";
import { roleHasCapability, type Capability, type Role } from "../domain/auth";
import type { Database, Sql } from "./database";
import { AuthorizationError, DomainError } from "./livestock";
import type { scopeSchema } from "../domain/tasks";
export class OperationScope {
  constructor(protected db: Database, protected organizationId: string, protected userId: string) {
    z.uuid().parse(organizationId); z.uuid().parse(userId);
  }
  protected scoped<T>(capability: Capability | null, work: (tx: Sql, role: Role) => Promise<T>) {
    return this.db.transaction(async tx => {
      await tx.query("SET LOCAL ROLE crest_app");
      await tx.query("SELECT set_config('crest.organization_id',$1,true)", [this.organizationId]);
      await tx.query("SELECT set_config('crest.user_id',$1,true)", [this.userId]);
      const [m] = await tx.query<{role: Role}>("SELECT role FROM organization_memberships WHERE organization_id=$1 AND user_id=$2 AND status='active' FOR SHARE", [this.organizationId,this.userId]);
      if (!m || (capability && !roleHasCapability(m.role,capability))) throw new AuthorizationError("Your active membership does not permit this action");
      return work(tx,m.role);
    });
  }
  protected async scope(tx: Sql, v: z.infer<typeof scopeSchema>) {
    if (!(await tx.query("SELECT id FROM farms WHERE id=$1",[v.farmId])).length) throw new DomainError("Farm not found in this organization");
    if (v.zoneId && !(await tx.query("SELECT id FROM zones WHERE id=$1 AND farm_id=$2",[v.zoneId,v.farmId])).length) throw new DomainError("Zone must belong to the selected farm");
    if (v.penId && (!v.zoneId || !(await tx.query("SELECT id FROM pens WHERE id=$1 AND zone_id=$2",[v.penId,v.zoneId])).length)) throw new DomainError("Pen must belong to the selected zone");
  }
}
