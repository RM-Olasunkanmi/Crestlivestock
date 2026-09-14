import Link from "next/link";
import { resolveContext } from "../../../server/context";
import { database } from "../../../server/database";
import { TaskService } from "../../../server/tasks";
import { CycleService } from "../../../server/cycles";
import { roleHasCapability } from "../../../domain/auth";
import { currencies } from "../../../domain/economics";
import { resolveSpeciesProfile } from "../../../domain/species";
import { Heading } from "../../view-components";
import { ProductForm } from "../../product-form";
import { marketplaceAction } from "../../marketplace-actions";
export default async function SellPage({searchParams}:{searchParams:Promise<{pen?:string;cycle?:string}>}){
 const {pen,cycle}=await searchParams;const {membership:m,service}=await resolveContext();if(!roleHasCapability(m.role,"economics.write"))return <p>Owner or manager permission is required to sell farm production.</p>;
 if(!pen){const options=await new TaskService(database(),m.organizationId,m.userId).options();return <><Heading eyebrow="SELL FROM PRODUCTION" title="Choose livestock to sell" detail="Select the area holding your livestock or producing the product."/>{options.pens.map(p=><p key={p.id}><Link href={`/marketplace/new?pen=${p.id}${cycle?`&cycle=${encodeURIComponent(cycle)}`:""}`}>{p.name}</Link></p>)}</>;}
 const d=await service.pen(pen);const cycles=(await new CycleService(database(),m.organizationId,m.userId).list()).filter(c=>c.farm_id===d.farm.id&&(!c.zone_id||c.zone_id===d.zone.id)&&(!c.pen_id||c.pen_id===pen));
 return <><Heading eyebrow="SELL FROM PRODUCTION" title={`Sell from ${d.pen.name}`} detail={`${d.pen.species} · ${d.expected} expected animals. You confirm what becomes public; the ledger stays private.`}/><section className="panel"><p>Check availability in person. Live livestock quantity is checked when creating the draft, but later mortality or sales may change actual stock. Publication is a separate confirmation.</p>
 <p className="hint">Do not include your exact farm address in the public description unless you want it visible to every buyer. Use the &ldquo;Public location detail&rdquo; option below and the separate pickup/delivery arrangement instead of typing an address into the description.</p>
 <ProductForm action={marketplaceAction.bind(null,"create")} submit="Save private listing draft" fields={[
 {name:"id",label:"",type:"hidden",value:crypto.randomUUID()},{name:"penId",label:"",type:"hidden",value:pen},{name:"cycleId",label:"Source production cycle (optional)",value:cycle,options:[{value:"",label:"Area records only"},...cycles.map(c=>({value:c.id,label:c.name}))]},
 {name:"category",label:"Product",options:(resolveSpeciesProfile(d.pen.species).marketProducts??[]).map(v=>({value:v,label:v.replaceAll("_"," ")}))},{name:"title",label:"Public listing title",value:`${d.pen.species} available`,required:true,maxLength:160},{name:"description",label:"Public description (do not include your exact address)",type:"textarea",required:true,maxLength:2000},{name:"quantity",label:"Quantity offered",value:d.expected?String(d.expected):"",required:true},{name:"unit",label:"Unit",value:"animal",required:true},{name:"minimumOrder",label:"Minimum order",value:"1",required:true},{name:"price",label:"Price per unit",required:true},{name:"currency",label:"Currency",value:"NGN",options:currencies.map(v=>({value:v,label:v}))},{name:"availableFrom",label:"Available from",type:"date",value:new Date().toISOString().slice(0,10),required:true},{name:"availableUntil",label:"Available until (optional)",type:"date"},{name:"fulfillment",label:"Pickup / delivery",options:["pickup","delivery","both"].map(v=>({value:v,label:v}))},{name:"publicPrecision",label:"Public location detail",options:[{value:"state",label:"Country and state only"},{value:"district",label:"Also show LGA / district"}]}]}/></section></>;
}
