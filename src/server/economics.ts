import { z } from "zod";
import { economicSchema,reversalSchema } from "../domain/economics";
import { OperationScope } from "./operation-scope";
import { DomainError } from "./livestock";
export type EconomicRecord={id:string;farm_id:string;zone_id:string|null;pen_id:string|null;cycle_id:string|null;kind:string;category:string;amount:string;currency:string;quantity:string|null;unit:string|null;description:string;occurred_at:Date;created_at:Date;created_by_user_id:string;reverses_id:string|null};
export class EconomicsService extends OperationScope {
  async record(input:unknown){const v=economicSchema.parse(input);return this.scoped('economics.write',async tx=>{
    await this.scope(tx,v);
    if(v.cycleId && !(await tx.query("SELECT id FROM production_cycles WHERE id=$1 AND farm_id=$2 AND (zone_id IS NULL OR zone_id=$3) AND (pen_id IS NULL OR pen_id=$4)",[v.cycleId,v.farmId,v.zoneId,v.penId])).length) throw new DomainError('Cycle must belong to this farm and contain the selected location');
    return (await tx.query<EconomicRecord>("INSERT INTO economic_records(id,organization_id,farm_id,zone_id,pen_id,cycle_id,kind,category,amount,currency,quantity,unit,description,occurred_at,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *",[v.id,this.organizationId,v.farmId,v.zoneId,v.penId,v.cycleId,v.kind,v.category,v.amount,v.currency,v.quantity,v.unit,v.description,v.occurredAt,this.userId]))[0];
  });}
  async reverse(input:unknown){const v=reversalSchema.parse(input);return this.scoped('economics.write',async tx=>{
    const [r]=await tx.query<EconomicRecord>('SELECT * FROM economic_records WHERE id=$1',[v.recordId]);if(!r)throw new DomainError('Economic record not found in this organization');
    if(r.reverses_id)throw new DomainError('A reversal cannot itself be reversed. Record a new corrected entry.');
    return (await tx.query<EconomicRecord>("INSERT INTO economic_records(id,organization_id,farm_id,zone_id,pen_id,cycle_id,kind,category,amount,currency,quantity,unit,description,occurred_at,created_by_user_id,reverses_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,clock_timestamp(),$14,$15) RETURNING *",[v.id,this.organizationId,r.farm_id,r.zone_id,r.pen_id,r.cycle_id,r.kind,r.category,r.amount,r.currency,r.quantity,r.unit,v.reason,this.userId,r.id]))[0];
  });}
  // farmId is an optional farm-scope filter: when supplied, every total/category/record is
  // restricted to that farm's evidence only, so a farm-scoped Money view never blends in another
  // farm's expenses/revenue. Callers must validate farmId belongs to this organization before
  // passing it (see resolveFarmScope in server/context.ts) -- an unrecognized id here simply
  // matches nothing, it is never trusted to widen access.
  async overview(cycleId:string|null=null,farmId:string|null=null){if(cycleId)z.uuid().parse(cycleId);if(farmId)z.uuid().parse(farmId);return this.scoped('economics.read',async tx=>{
    const [summary]=await tx.query<{currency:string|null;expenses:string;revenue:string;margin:string;feed_share:string|null}>(`WITH entries AS (SELECT *,amount*CASE WHEN reverses_id IS NULL THEN 1 ELSE -1 END signed FROM economic_records WHERE ($1::uuid IS NULL OR cycle_id=$1) AND ($2::uuid IS NULL OR farm_id=$2)), totals AS (SELECT min(currency) currency,COALESCE(sum(signed) FILTER(WHERE kind='expense'),0) expenses,COALESCE(sum(signed) FILTER(WHERE kind='revenue'),0) revenue,COALESCE(sum(signed) FILTER(WHERE kind='expense' AND category='feed'),0) feed FROM entries) SELECT currency,expenses::text,revenue::text,(revenue-expenses)::text margin,(100*feed/NULLIF(expenses,0))::text feed_share FROM totals`,[cycleId,farmId]);
    const categories=await tx.query<{kind:string;category:string;amount:string}>("SELECT kind,category,sum(amount*CASE WHEN reverses_id IS NULL THEN 1 ELSE -1 END)::text amount FROM economic_records WHERE ($1::uuid IS NULL OR cycle_id=$1) AND ($2::uuid IS NULL OR farm_id=$2) GROUP BY kind,category ORDER BY kind,category",[cycleId,farmId]);
    const records=await tx.query<EconomicRecord>("SELECT * FROM economic_records WHERE ($1::uuid IS NULL OR cycle_id=$1) AND ($2::uuid IS NULL OR farm_id=$2) ORDER BY created_at DESC,id LIMIT 50",[cycleId,farmId]);
    return {summary,categories,records};
  });}
}
