import Link from "next/link";
import { notFound } from "next/navigation";
import { ZodError } from "zod";
import { resolveContext } from "../../../server/context";
import { database } from "../../../server/database";
import { SensorService } from "../../../server/sensors";
import { CaptureService } from "../../../server/captures";
import { DomainError } from "../../../server/livestock";
import { roleHasCapability } from "../../../domain/auth";
import { ProductForm } from "../../product-form";
import { sensorAction } from "../../product-actions";
import { Heading,Empty,formatDate } from "../../view-components";
export default async function DevicePage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const {membership:m}=await resolveContext();const s=new SensorService(database(),m.organizationId,m.userId);const d=await s.detail(id).catch(e=>{if(e instanceof DomainError||e instanceof ZodError)notFound();throw e;});
 const device=d.device;const hidden={name:'sensorId',label:'',type:'hidden',value:id};
 // Reference photo is optional supporting evidence only -- the device still works fully without one.
 const referencePhotoUrl=d.placement?.reference_capture_id?await new CaptureService(database(),m.organizationId,m.userId).resolveViewUrl(d.placement.reference_capture_id).catch(()=>null):null;
 return <><Link href="/environment">← Environment</Link><Heading eyebrow={device.external_device_id} title={device.name} detail={`${device.device_type} · ${device.lifecycle_status} · Health: ${d.health}. Stale after ${device.stale_after_minutes} minutes; offline after ${device.offline_after_minutes} minutes.`}/>
 {d.placement?<section className="panel"><h2>Field location</h2><p>X: {d.placement.local_x} m · Y: {d.placement.local_y} m · Z: {d.placement.local_z===null?'not recorded':`${d.placement.local_z} m`}</p><p>{d.placement.location_label}: {d.placement.landmark_description}</p>
 <p>{device.pen_id&&<Link href={`/pens/${device.pen_id}/location?sensor=${id}`}>Open pen location →</Link>}{referencePhotoUrl&&<> · <Link href={referencePhotoUrl}>View reference photo →</Link></>}</p></section>
 :device.pen_id&&<p><Link href={`/pens/${device.pen_id}/location?sensor=${id}`}>Locate device in pen →</Link></p>}
 {d.metrics.map(c=><p key={c.metric} className="hint">Latest {c.metric}: {c.reading?`${c.reading.value} ${c.unit} · ${formatDate(c.reading.observed_at)}`:'No readings'} · {c.health}</p>)}
 <div className="workspace"><section><h2>Recent sensor readings (latest 100 received)</h2>{!d.history.length&&<Empty>No readings received. No environmental values are assumed.</Empty>}{d.history.map(r=><article className="card" key={r.id}><strong>{r.metric}: {r.value} {r.unit}</strong><p>Observed: {formatDate(r.observed_at)} · Quality: {r.quality}</p><p>Received: {formatDate(r.received_at)} · Source: {r.source}</p></article>)}</section><section>
 {roleHasCapability(m.role,'sensor.manage')&&<section className="panel"><h2>Configure a sensor reading type</h2><p>Metric keys are extensible (temperature, humidity, ammonia, water_flow…). Limits are inclusive. Use device units; no automatic conversion. Reading type definitions are retained unchanged.</p><ProductForm action={sensorAction.bind(null,'channel')} submit="Add reading type" fields={[hidden,{name:'metric',label:'Metric key',required:true},{name:'unit',label:'Unit',required:true},...['warningLow','warningHigh','criticalLow','criticalHigh'].map(name=>({name,label:({warningLow:'Warning lower limit',warningHigh:'Warning upper limit',criticalLow:'Critical lower limit',criticalHigh:'Critical upper limit'} as Record<string,string>)[name],type:'number',step:'any'}))]}/></section>}
 {roleHasCapability(m.role,'sensor.ingest')&&d.channels.length>0&&<section className="panel"><h2>Record reading</h2><p>Manual/imported evidence entry. Identify the real source; this is not automatic live sensor data.</p><ProductForm key={crypto.randomUUID()} action={sensorAction.bind(null,'reading')} submit="Record sensor reading" fields={[hidden,{name:'id',label:'',type:'hidden',value:crypto.randomUUID()},{name:'metric',label:'Metric',options:d.channels.map(c=>({value:c.metric,label:`${c.metric} (${c.unit})`}))},{name:'unit',label:'Unit (must match channel)',required:true},{name:'value',label:'Measured value',type:'number',step:'any',required:true},{name:'observedAt',label:'Observed at (UTC)',type:'datetime-local',step:'1',required:true,value:new Date().toISOString().slice(0,19)},{name:'quality',label:'Quality',options:['valid','suspect','invalid'].map(v=>({value:v,label:v}))},{name:'source',label:'Source / import reference',required:true}]}/></section>}
 {roleHasCapability(m.role,'task.create')&&<section className="panel"><h2>Create sensor-check task</h2><ProductForm action={sensorAction.bind(null,'task')} submit="Create linked task" fields={[hidden,{name:'id',label:'',type:'hidden',value:crypto.randomUUID()},{name:'title',label:'Task title',required:true,value:`Check ${device.name}`},{name:'instructions',label:'Instructions',type:'textarea',value:'Locate the sensor in the pen viewer, inspect the device, and record a field observation.'},{name:'priority',label:'Priority',options:['normal','high','urgent','low'].map(v=>({value:v,label:v}))}]}/></section>}
 </section></div></>;
}
