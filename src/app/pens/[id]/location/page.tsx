import Link from "next/link";
import { notFound } from "next/navigation";
import { ZodError } from "zod";
import { resolveContext } from "../../../../server/context";
import { database } from "../../../../server/database";
import { SensorService } from "../../../../server/sensors";
import { CaptureService } from "../../../../server/captures";
import { DomainError } from "../../../../server/livestock";
import { roleHasCapability } from "../../../../domain/auth";
import { Heading,Empty,formatDate } from "../../../view-components";
import { ProductForm } from "../../../product-form";
import { sensorAction } from "../../../product-actions";
import { PenViewer } from "./pen-viewer";
import { FreshnessRefresh } from "../../../freshness-refresh";
import { resolveSpeciesProfile } from "../../../../domain/species";
export default async function LocationPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{sensor?:string}>}){
 const {id}=await params;const {sensor}=await searchParams;const {membership:m,service}=await resolveContext();const s=new SensorService(database(),m.organizationId,m.userId);
 const pen=await service.pen(id).catch(e=>{if(e instanceof DomainError||e instanceof ZodError)notFound();throw e;});const layout=await s.penLayout(id);const devices=await s.overview(id);const can=roleHasCapability(m.role,'spatial.manage');
 const areaLabel=resolveSpeciesProfile(pen.pen.species).areaLabel;
 const captureService=new CaptureService(database(),m.organizationId,m.userId);
 const captures=await captureService.list(id).catch(()=>[]);
 // Reference photo is optional supporting evidence -- resolved only for devices that have one; a
 // device without a placement or without a reference_capture_id still renders fully.
 const referencePhotoUrls=Object.fromEntries((await Promise.all(devices.filter(d=>d.placement?.reference_capture_id).map(async d=>[d.id,await captureService.resolveViewUrl(d.placement!.reference_capture_id!).catch(()=>null)] as const))));
 return <><FreshnessRefresh/><Link href={`/pens/${id}`}>← Pen evidence</Link><Heading eyebrow="FIELD LOCATION" title={`${pen.pen.name} · Device locations`} detail="Find a device using measured local coordinates and recognizable landmarks."/>
 {layout?<PenViewer layout={layout} selected={sensor} areaLabel={areaLabel} markers={devices.map(d=>({id:d.id,name:d.name,health:d.health,x:d.placement?.local_x??null,y:d.placement?.local_y??null,z:d.placement?.local_z??null,label:d.placement?.location_label??d.name,description:d.placement?.landmark_description??'',readings:d.metrics.map(c=>`${c.metric}: ${c.reading?`${c.reading.value} ${c.unit} · ${formatDate(c.reading.observed_at)}`:'No readings'} · ${c.health}`),referencePhotoUrl:referencePhotoUrls[d.id]??null}))}/>:<Empty>No measured {areaLabel.toLowerCase()} layout recorded. Coordinates will not be invented.</Empty>}
 {!devices.length&&<Empty>No devices in this pen. <Link href="/environment">Register a sensor</Link>.</Empty>}
 {can&&!layout&&<section className="panel"><h2>Record measured layout</h2><p>Confirm these measurements before saving. This first layout is immutable; geometry revision tooling is deferred.</p><ProductForm action={sensorAction.bind(null,'layout')} submit={`Save ${areaLabel.toLowerCase()} layout`} fields={[{name:'penId',label:'',type:'hidden',value:id},...['lengthM','widthM','heightM','gridIntervalM'].map(name=>({name,label:({lengthM:'Length (m)',widthM:'Width (m)',heightM:'Height (m, optional)',gridIntervalM:'Grid interval (m)'} as Record<string,string>)[name],type:'number',step:'any',required:name!=='heightM'})),{name:'originDescription',label:'Origin landmark',required:true},{name:'orientationDegrees',label:'Orientation (degrees, 0–359)',type:'number',step:'any',required:true,value:'0'},{name:'referenceLabel',label:'Local coordinate reference label',required:true,value:`${areaLabel} local metres`}]}/></section>}
 {can&&layout&&devices.length>0&&<section className="panel"><h2>Record device location</h2><p>Relocation appends a new placement. Earlier location evidence is retained. A reference photo is optional supporting evidence -- a device works fully without one.</p><ProductForm action={sensorAction.bind(null,'place')} submit="Save device location" fields={[{name:'id',label:'',type:'hidden',value:crypto.randomUUID()},{name:'penId',label:'',type:'hidden',value:id},{name:'sensorId',label:'Device',value:sensor,options:devices.map(d=>({value:d.id,label:d.name}))},...['localX','localY','localZ'].map(name=>({name,label:({localX:'X (m)',localY:'Y (m)',localZ:'Z (m, optional)'} as Record<string,string>)[name],type:'number',step:'any',required:name!=='localZ'})),{name:'locationLabel',label:'Location label',required:true},{name:'landmarkDescription',label:'Landmark description',type:'textarea',required:true,maxLength:1000},{name:'referenceCaptureId',label:'Reference photo (optional)',options:[{value:'',label:'None'},...captures.map(c=>({value:c.capture_id,label:`${c.viewpoint} (${formatDate(c.captured_at)})`}))]}]}/></section>}</>;
}
