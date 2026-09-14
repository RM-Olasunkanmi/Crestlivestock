import { farmAccessSchema, farmProfileSchema, farmSetupSchema } from "../domain/farm-profile";
import { OperationScope } from "./operation-scope";
import { DomainError, type Farm } from "./livestock";

export class FarmProfileService extends OperationScope {
  setup(input: unknown) {
    const v = farmSetupSchema.parse(input);
    return this.scoped("hierarchy.write", async tx => {
      await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,16))", [v.id]);
      const [prior] = await tx.query<Farm & { setup_payload: unknown }>("SELECT * FROM farms WHERE id=$1", [v.id]);
      if (prior) {
        if (JSON.stringify(farmSetupSchema.parse(prior.setup_payload)) !== JSON.stringify(v)) throw new DomainError("Setup reference already used. Open your farms before retrying.");
        return prior;
      }
      const [farm] = await tx.query<Farm>(`INSERT INTO farms(id,organization_id,name,code,country,admin_region,admin_district,locality,livestock_species,setup_payload,created_by_user_id)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [v.id,this.organizationId,v.name,`F-${v.id.slice(0,8).toUpperCase()}`,v.country||null,v.adminRegion||null,v.adminDistrict||null,v.locality||null,[...new Set(v.areas.map(a=>a.species))],JSON.stringify(v),this.userId]);
      for (const [i,a] of v.areas.entries()) {
        const [section] = await tx.query<{id:string}>("INSERT INTO zones(organization_id,farm_id,name,code,created_by_user_id) VALUES($1,$2,$3,$4,$5) RETURNING id",[this.organizationId,farm.id,`${a.species} section`,`S-${i+1}`,this.userId]);
        const [area] = await tx.query<{id:string}>("INSERT INTO pens(organization_id,zone_id,name,code,species,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",[this.organizationId,section.id,a.name,`A-${i+1}`,a.species,this.userId]);
        if (a.quantity) await tx.query("INSERT INTO population_events(organization_id,pen_id,event_type,quantity,occurred_at,source,created_by_user_id) VALUES($1,$2,'opening_balance',$3,clock_timestamp(),'Manual Crest Livestock setup',$4)",[this.organizationId,area.id,a.quantity,this.userId]);
      }
      return farm;
    });
  }
  update(input: unknown) {
    const v = farmProfileSchema.parse(input);
    return this.scoped("hierarchy.write",async tx=>{
      const rows = await tx.query<Farm>("UPDATE farms SET country=$1,admin_region=$2,admin_district=$3,locality=$4,livestock_species=$5,updated_at=clock_timestamp() WHERE id=$6 RETURNING *",[v.country||null,v.adminRegion||null,v.adminDistrict||null,v.locality||null,[...new Set(v.species)],v.farmId]);
      if (!rows.length) throw new DomainError("Farm not found");
      return rows[0];
    });
  }
  portfolio() {
    return this.scoped("hierarchy.write", tx=>tx.query<Farm & { species_present:string[]; expected:string; active_cycles:string; task_exceptions:string; urgent_observations:string }>(`SELECT f.*,
      ARRAY(SELECT DISTINCT p.species FROM pens p JOIN zones z ON z.id=p.zone_id WHERE z.farm_id=f.id ORDER BY p.species) species_present,
      (SELECT COALESCE(sum(e.quantity),0)::text FROM population_events e JOIN pens p ON p.id=e.pen_id JOIN zones z ON z.id=p.zone_id WHERE z.farm_id=f.id) expected,
      (SELECT count(*)::text FROM production_cycles c WHERE c.farm_id=f.id AND c.status='active') active_cycles,
      (SELECT count(*)::text FROM tasks t WHERE t.farm_id=f.id AND t.status NOT IN ('completed','cancelled') AND (t.status='blocked' OR t.due_at<clock_timestamp())) task_exceptions,
      (SELECT count(*)::text FROM field_observations o WHERE o.farm_id=f.id AND o.severity='urgent' AND o.observed_at>clock_timestamp()-interval '7 days') urgent_observations
      FROM farms f ORDER BY f.name,f.id LIMIT 500`));
  }
  restrictMember(input: unknown) {
    const v=farmAccessSchema.parse(input);
    return this.scoped("membership.manage",async tx=>{
      const [member]=await tx.query<{role:string}>("SELECT role FROM organization_memberships WHERE user_id=$1 FOR UPDATE",[v.userId]);
      if(!member || ["owner","manager"].includes(member.role) || v.userId===this.userId) throw new DomainError("Only local staff can be restricted to selected farms");
      const farms=await tx.query<{id:string}>("SELECT id FROM farms WHERE id=ANY($1::uuid[])",[v.farmIds]);
      if(farms.length!==new Set(v.farmIds).size) throw new DomainError("Select farms from this organization");
      await tx.query("DELETE FROM farm_member_access WHERE user_id=$1",[v.userId]);
      for(const id of new Set(v.farmIds)) await tx.query("INSERT INTO farm_member_access(organization_id,user_id,farm_id,granted_by_user_id) VALUES($1,$2,$3,$4)",[this.organizationId,v.userId,id,this.userId]);
      await tx.query("UPDATE organization_memberships SET farm_restricted=$1,updated_at=clock_timestamp() WHERE user_id=$2",[v.restricted,v.userId]);
    });
  }
  accessSettings() { return this.scoped("membership.manage",tx=>tx.query<{user_id:string;farm_restricted:boolean;farm_ids:string[]}>("SELECT m.user_id,m.farm_restricted,ARRAY(SELECT a.farm_id FROM farm_member_access a WHERE a.user_id=m.user_id) farm_ids FROM organization_memberships m")); }
}
