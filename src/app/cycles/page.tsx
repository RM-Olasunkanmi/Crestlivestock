import Link from "next/link";
import { resolveContext } from "../../server/context";
import { database } from "../../server/database";
import { CycleService } from "../../server/cycles";
import { TaskService } from "../../server/tasks";
import { roleHasCapability } from "../../domain/auth";
import { ProductForm } from "../product-form";
import { createCycleAction } from "../product-actions";
import { Empty,Heading } from "../view-components";
export const dynamic="force-dynamic";
export default async function CyclesPage(){
  const {membership:m}=await resolveContext();const cycles=await new CycleService(database(),m.organizationId,m.userId).list();
  const options=await new TaskService(database(),m.organizationId,m.userId).options();
  return <><Heading eyebrow="PRODUCTION" title="Production cycles" detail="Managed production periods for any species. Activation includes only pens whose species matches the cycle (case-insensitive), and freezes that pen set and ledger evidence."/>
    <div className="workspace"><section><h2>Recent cycles</h2>{!cycles.length && <Empty>No cycles yet.</Empty>}{cycles.map(c=><Link className="card" key={c.id} href={`/cycles/${c.id}`}><h3>{c.name}</h3><p>{c.code} · {c.species} · {c.status}</p></Link>)}</section>
    {roleHasCapability(m.role,'cycle.manage') && <section className="panel"><h2>Plan cycle</h2><ProductForm action={createCycleAction} submit="Plan cycle" locations={options} fields={[
      {name:'id',label:'',type:'hidden',value:crypto.randomUUID()},
      {name:'name',label:'Cycle name',required:true,maxLength:120},{name:'code',label:'Cycle code',required:true,maxLength:32},
      {name:'species',label:'Species',required:true,maxLength:80},{name:'productionType',label:'Production type',required:true,maxLength:80},
      {name:'startAt',label:'Planned start (UTC)',type:'datetime-local',step:'1',required:true,value:new Date().toISOString().slice(0,19)},
      {name:'plannedEndAt',label:'Planned end (UTC)',type:'datetime-local',step:'1'},{name:'notes',label:'Notes',type:'textarea'},
    ]}/></section>}</div></>;
}
