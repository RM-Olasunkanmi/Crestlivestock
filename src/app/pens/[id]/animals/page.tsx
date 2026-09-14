import Link from "next/link";
import { resolveContext } from "../../../../server/context";
import { database } from "../../../../server/database";
import { AnimalService } from "../../../../server/animals";
import { resolveSpeciesProfile } from "../../../../domain/species";
import { roleHasCapability } from "../../../../domain/auth";
import { Heading } from "../../../view-components";
import { ProductForm } from "../../../product-form";
import { animalAction } from "../../../animal-actions";
export default async function AnimalsPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const {membership:m,service}=await resolveContext();const {pen}=await service.pen(id);
 const s=new AnimalService(database(),m.organizationId,m.userId);const animals=await s.list(id);const groups=await s.groups(id);const p=resolveSpeciesProfile(pen.species);
 const hidden=[{name:"id",label:"",type:"hidden",value:crypto.randomUUID()},{name:"penId",label:"",type:"hidden",value:id}];
 return <><Link href={`/pens/${id}`}>← {pen.name} population records</Link><Heading eyebrow={p.label} title={`${pen.name} · ${p.groupLabel.toLowerCase()} and animal register`} detail="Identify livestock already included in the area's population. Registering a group or tag does not increase the official population."/>
 <section className="panel"><h2>{p.groupLabel} register</h2>{groups.map(g=><p key={g.id}>{g.name} · {g.species}</p>)}<p>Group membership is descriptive. Population is still accounted for by area, not separately for each group.</p>
 {roleHasCapability(m.role,"hierarchy.write")&&<ProductForm action={animalAction.bind(null,"group")} submit={`Add ${p.groupLabel.toLowerCase()}`} fields={[...hidden,{name:"name",label:`${p.groupLabel} name`,required:true},{name:"notes",label:"Notes",type:"textarea"}]}/>}</section>
 {p.supportsIndividualTracking&&<><section className="panel"><h2>Individual animals</h2>{animals.map(a=><p key={a.id}><Link href={`/animals/${a.id}`}>{a.tag} · {a.name||a.species}</Link></p>)}{!animals.length&&<p>No individual tags registered. Individual tracking is optional.</p>}</section>
 {roleHasCapability(m.role,"evidence.write")&&<section className="panel"><h2>Register {p.individualLabel.toLowerCase()}</h2><ProductForm action={animalAction.bind(null,"register")} submit="Register animal already in population" fields={[...hidden,{name:"tag",label:"Animal tag / identifier",required:true,maxLength:120},{name:"name",label:"Name (optional)"},{name:"sex",label:"Sex",options:["unknown","female","male"].map(v=>({value:v,label:v}))},{name:"breed",label:"Breed (optional)"},{name:"dateOfBirth",label:"Date of birth (optional)",type:"date"},{name:"groupId",label:`${p.groupLabel} (optional)`,options:[{value:"",label:"No group"},...groups.map(g=>({value:g.id,label:g.name}))]},{name:"acquisitionSource",label:"Acquisition source",required:true},{name:"notes",label:"Notes",type:"textarea"}]}/></section>}</>}
 </>;
}
