import Link from "next/link";
import { resolveContext, resolveFarmScope } from "../../../server/context";
import { database } from "../../../server/database";
import { AnimalIntelligenceService } from "../../../server/animal-intelligence";
import { roleHasCapability } from "../../../domain/auth";
import { ProductForm } from "../../product-form";
import { animalAction } from "../../animal-actions";
import { Heading,formatDate } from "../../view-components";
export default async function ObservationsPage({searchParams}:{searchParams:Promise<{farm?:string}>}){
 const {membership:m,service:livestock}=await resolveContext();
 const farm=await resolveFarmScope(livestock,(await searchParams).farm);
 const rows=await new AnimalIntelligenceService(database(),m.organizationId,m.userId).list(null,farm?.id??null);
 return <><Heading eyebrow="MONITORING" title="Animal observations to review" scope={farm} detail="Automated estimates are uncertain evidence. Inspect animals before verifying. Verification alone never changes the official population."/><p>No Crest counting or inactivity model is running. This workflow accepts observations from future authorized model/integration services.</p>
 {farm && <p className="hint">{`Showing only ${farm.name}'s observations.`} <Link href="/monitoring/observations">View all farms →</Link></p>}
 {!rows.length&&<section className="panel">{farm?`No automated observations received for ${farm.name}. `:'No automated observations received. '}Continue using <Link href="/">manual livestock records</Link>.</section>}
 {rows.map(o=><article className="panel" key={o.id}><h2>{o.observation_type.replaceAll("_"," ")} · {o.pen_name}</h2><p>{o.species} · {o.status} · observed {formatDate(o.observed_at)}</p><p>Official expected population: <strong>{o.expected}</strong> · {o.observation_type==="estimated_count"?"Automated estimate":"Observation value"}: <strong>{o.value??"Not supplied"}</strong> · confidence {(o.confidence*100).toFixed(0)}%</p><p>Source: {o.source} · model/rule version: {o.model_version}</p>
 {o.local_position&&<p>Approximate location: {o.local_position.label} · X {o.local_position.x} m, Y {o.local_position.y} m · reported accuracy {o.local_position.accuracyM} m. External calibration is not verified by Crest.</p>}
 <p><Link href={`/pens/${o.pen_id}`}>Inspect area records / record physical count</Link> · <Link href="/tasks/new">Create inspection task</Link></p>
 {roleHasCapability(m.role,"observation.write")&&["detected","acknowledged","verified"].includes(o.status)&&<ProductForm action={animalAction.bind(null,"review")} submit="Save human review" fields={[{name:"id",label:"",type:"hidden",value:crypto.randomUUID()},{name:"observationId",label:"",type:"hidden",value:o.id},{name:"status",label:"Inspection outcome",options:(o.status==="verified"?["resolved"]:o.status==="detected"?["acknowledged","verified","rejected"]:["verified","rejected"]).map(v=>({value:v,label:v==="verified"?"Verified after physical inspection":v}))},{name:"note",label:"Inspection findings and reason",type:"textarea",required:true}]}/>}
 {roleHasCapability(m.role,"cycle.manage")&&o.status==="verified"&&["possible_mortality","unusual_inactivity","welfare_concern"].includes(o.observation_type)&&<details><summary>Explicitly record confirmed mortality</summary><p>Use only the number of deaths physically confirmed. This removes animals from the official population.</p><ProductForm action={animalAction.bind(null,"mortality")} submit="Confirm mortality and update ledger" fields={[{name:"eventId",label:"",type:"hidden",value:crypto.randomUUID()},{name:"observationId",label:"",type:"hidden",value:o.id},{name:"quantity",label:"Physically confirmed deaths",type:"number",step:"1",required:true},{name:"note",label:"Approval reason",type:"textarea",required:true},{name:"confirmedByInspection",label:"Human confirmation",required:true,options:[{value:"",label:"Choose confirmation"},{value:"true",label:"I confirm these deaths were physically inspected"}]}]}/></details>}
 </article>)}</>;
}
