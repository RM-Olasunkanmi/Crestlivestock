import Link from "next/link";
import { resolveContext } from "../../../../server/context";
import { database } from "../../../../server/database";
import { TaskService } from "../../../../server/tasks";
import { roleHasCapability } from "../../../../domain/auth";
import { resolveSpeciesProfile } from "../../../../domain/species";
import { ProductForm } from "../../../product-form";
import { animalAction } from "../../../animal-actions";
import { Heading,formatDate } from "../../../view-components";
export default async function AreaObservationsPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const {membership:m,service}=await resolveContext();const {pen}=await service.pen(id);const profile=resolveSpeciesProfile(pen.species);const rows=await new TaskService(database(),m.organizationId,m.userId).areaObservations(id);
 return <><Link href={`/pens/${id}`}>← {pen.name}</Link><Heading eyebrow={`${profile.label} · ${profile.areaLabel}`} title="Manual farm observations" detail="Record health, behaviour, feed and water observations without sensors or an assigned task. Mortality observations do not change population; record confirmed deaths separately."/>
 {roleHasCapability(m.role,"observation.write")&&<section className="panel"><ProductForm action={animalAction.bind(null,"field")} submit="Save manual observation" fields={[{name:"id",label:"",type:"hidden",value:crypto.randomUUID()},{name:"penId",label:"",type:"hidden",value:id},{name:"category",label:"What did you observe?",options:["livestock_health","livestock_behaviour","feed","water","mortality","sanitation","environment","general"].map(v=>({value:v,label:v.replaceAll("_"," ")}))},{name:"severity",label:"Attention needed",options:["normal","concern","urgent"].map(v=>({value:v,label:v}))},{name:"note",label:"Observation",type:"textarea",required:true},{name:"observedAt",label:"Observed at (UTC)",type:"datetime-local",step:"1",required:true,value:new Date().toISOString().slice(0,19)}]}/></section>}
 <section className="panel"><h2>Recent observations</h2>{rows.map(o=><article className="evidence" key={o.id}><h3>{o.category.replaceAll("_"," ")} · {o.severity}</h3><p>{o.note}</p><small>{formatDate(o.observed_at)} · {o.author}</small></article>)}</section></>;
}
