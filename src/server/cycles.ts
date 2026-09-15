import { z } from "zod";
import { cycleSchema,cycleTransitionSchema,cycleTransitions,snapshotPopulation,type CycleStatus,type PopulationSnapshot } from "../domain/cycles";
import { OperationScope } from "./operation-scope";
import { DomainError } from "./livestock";
export type Cycle = {id:string;organization_id:string;farm_id:string;zone_id:string|null;pen_id:string|null;name:string;code:string;species:string;production_type:string;status:CycleStatus;start_at:Date;planned_end_at:Date|null;actual_end_at:Date|null;opening_evidence:PopulationSnapshot|null;closing_evidence:PopulationSnapshot|null;notes:string;closure_note:string;created_by_user_id:string;closed_by_user_id:string|null};
export class CycleService extends OperationScope {
  // farmId optionally restricts the list to one farm's cycles -- validated by the caller against
  // this organization before being passed in (see resolveFarmScope), never trusted as-is.
  list(farmId:string|null=null) {if(farmId)z.uuid().parse(farmId);return this.scoped(null,tx=>tx.query<Cycle>("SELECT * FROM production_cycles WHERE ($1::uuid IS NULL OR farm_id=$1) ORDER BY created_at DESC LIMIT 100",[farmId]));}
  async create(input:unknown) {
    const v=cycleSchema.parse(input);
    return this.scoped("cycle.manage",async tx=>{
      await this.scope(tx,v);
      return (await tx.query<Cycle>("INSERT INTO production_cycles(id,organization_id,farm_id,zone_id,pen_id,name,code,species,production_type,start_at,planned_end_at,notes,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *",[v.id,this.organizationId,v.farmId,v.zoneId,v.penId,v.name,v.code,v.species,v.productionType,v.startAt,v.plannedEndAt,v.notes,this.userId]))[0];
    });
  }
  async transition(input:unknown) {
    const v=cycleTransitionSchema.parse(input);
    return this.scoped("cycle.manage",async tx=>{
      const [c]=await tx.query<Cycle>("SELECT * FROM production_cycles WHERE id=$1 FOR UPDATE",[v.id]);
      if(!c) throw new DomainError("Cycle not found in this organization");
      if(!cycleTransitions[c.status].includes(v.status)) throw new DomainError(`Cannot transition ${c.status} to ${v.status}`);
      if(v.status==='active' && new Date(c.start_at)>new Date()) throw new DomainError("Planned start is still in the future");
      return (await tx.query<Cycle>("UPDATE production_cycles SET status=$1,closure_note=$2,closed_by_user_id=$3 WHERE id=$4 RETURNING *",[v.status,v.note,v.status==='active'?null:this.userId,v.id]))[0];
    });
  }
  async detail(id:string) {
    z.uuid().parse(id);
    return this.scoped(null,async tx=>{
      const [cycle]=await tx.query<Cycle>("SELECT * FROM production_cycles WHERE id=$1 FOR SHARE",[id]);
      if(!cycle) throw new DomainError("Cycle not found in this organization");
      const [m]=await tx.query<{additions:string;mortality:string;removals:string;corrections:string;correction_count:string}>(`SELECT
        COALESCE(sum(quantity) FILTER(WHERE event_type IN ('birth','acquisition','opening_balance')),0)::text additions,
        COALESCE(-sum(quantity) FILTER(WHERE event_type='mortality'),0)::text mortality,
        COALESCE(-sum(quantity) FILTER(WHERE event_type IN ('sale','slaughter')),0)::text removals,
        COALESCE(sum(quantity) FILTER(WHERE event_type IN ('adjustment','reconciliation')),0)::text corrections,
        count(*) FILTER(WHERE event_type IN ('adjustment','reconciliation'))::text correction_count
        FROM population_events e JOIN jsonb_array_elements($1::jsonb) o ON e.pen_id=(o->>'penId')::uuid
        WHERE e.sequence>(o->>'version')::bigint AND ($2::jsonb IS NULL OR e.sequence<=(SELECT (c->>'version')::bigint FROM jsonb_array_elements($2::jsonb) c WHERE c->>'penId'=e.pen_id::text))`,[JSON.stringify(cycle.opening_evidence?.pens??[]),cycle.closing_evidence?JSON.stringify(cycle.closing_evidence.pens):null]);
      const opening=snapshotPopulation(cycle.opening_evidence), closing=snapshotPopulation(cycle.closing_evidence);
      const additions=Number(m.additions),mortality=Number(m.mortality),removals=Number(m.removals),corrections=Number(m.corrections);
      return {cycle,opening,closing,additions,mortality,removals,corrections,
        survival:cycle.status==='completed' && opening!==null && opening+additions>0 && Number(m.correction_count)===0 ? 100*(opening+additions-mortality)/(opening+additions):null,
        duration:cycle.opening_evidence ? Math.max(0,((cycle.actual_end_at?new Date(cycle.actual_end_at).getTime():Date.now())-new Date(cycle.start_at).getTime())/86400000):null};
    });
  }
}
