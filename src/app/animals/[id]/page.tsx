import Link from "next/link";
import { resolveContext } from "../../../server/context";
import { database } from "../../../server/database";
import { AnimalService } from "../../../server/animals";
import { resolveSpeciesProfile } from "../../../domain/species";
import { roleHasCapability } from "../../../domain/auth";
import { ProductForm } from "../../product-form";
import { animalAction } from "../../animal-actions";
import { Heading,formatDate } from "../../view-components";
export default async function AnimalPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const {membership:m}=await resolveContext();const {animal:a,events}=await new AnimalService(database(),m.organizationId,m.userId).detail(id);const p=resolveSpeciesProfile(a.species);
 const hidden=[{name:"id",label:"",type:"hidden",value:crypto.randomUUID()},{name:"animalId",label:"",type:"hidden",value:id}];
 const common=[{name:"note",label:"Observation / notes",type:"textarea",required:true},{name:"observedAt",label:"Observed at (UTC)",type:"datetime-local",step:"1",required:true,value:new Date().toISOString().slice(0,19)}];
 const health=["health_observation",...p.healthEvents.filter(e=>["vaccination","deworming"].includes(e)),...(p.productionEvents.includes("breeding")?["breeding_status"]:[])];
 return <><Link href={`/pens/${a.pen_id}/animals`}>← Animal register</Link><Heading eyebrow={a.species} title={`${a.tag}${a.name?` · ${a.name}`:""}`} detail={`${a.sex} · ${a.breed||"Breed not recorded"} · Source: ${a.acquisition_source}`}/><p>Registered identity; current life status and transfers are not tracked yet. Population changes are recorded separately in the area ledger.</p>
 {roleHasCapability(m.role,"evidence.write")&&<div className="forms-grid"><section className="panel"><h2>Health and husbandry</h2><ProductForm action={animalAction.bind(null,"event")} submit="Save animal observation" fields={[...hidden,{name:"eventType",label:"Record type",options:health.map(e=>({value:e,label:e.replaceAll("_"," ")}))},...common]}/></section>
 <section className="panel"><h2>Weight</h2><ProductForm action={animalAction.bind(null,"event")} submit="Save weight" fields={[...hidden.map(f=>f.name==="id"?{...f,value:crypto.randomUUID()}:f),{name:"eventType",label:"",type:"hidden",value:"weight"},{name:"value",label:"Weight (kg)",type:"number",step:"any",required:true},...common]}/></section></div>}
 <section className="panel"><h2>Animal history</h2>{events.map(e=><article className="evidence" key={e.id}><h3>{e.event_type.replaceAll("_"," ")}{e.value!==null?` · ${e.value} kg`:""}</h3><p>{e.note}</p><small>{formatDate(e.observed_at)} · {e.source}</small></article>)}</section></>;
}
