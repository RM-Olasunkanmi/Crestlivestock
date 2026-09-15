import Link from "next/link";
import { resolveContext, resolveFarmScope } from "../../server/context";
import { database } from "../../server/database";
import { SensorService } from "../../server/sensors";
import { TaskService } from "../../server/tasks";
import { roleHasCapability } from "../../domain/auth";
import { ProductForm } from "../product-form";
import { sensorAction } from "../product-actions";
import { Heading,Empty,formatDate } from "../view-components";
import { FreshnessRefresh } from "../freshness-refresh";
export const dynamic='force-dynamic';
export default async function EnvironmentPage({searchParams}:{searchParams:Promise<{farm?:string}>}){
 const {membership:m,service:livestock}=await resolveContext();
 const farm=await resolveFarmScope(livestock,(await searchParams).farm);
 const devices=await new SensorService(database(),m.organizationId,m.userId).overview(null,farm?.id??null);
 const options=await new TaskService(database(),m.organizationId,m.userId).options();
 return <><FreshnessRefresh/><Heading eyebrow="ENVIRONMENT" title="Monitoring" scope={farm} detail="Persisted readings only. Health uses observed timestamps, quality and configured limits. Status refreshes every 30 seconds while visible; this is not a live stream."/>
 {farm && <p className="hint">{`Showing only ${farm.name}'s devices.`} <Link href="/environment">View all farms →</Link></p>}
 <div className="metrics">{['critical','warning','stale','offline'].map(status=><section className="metric" key={status}><h2>{status} devices</h2><strong>{devices.filter(d=>d.health===status).length}</strong></section>)}</div>
 <p className="hint">Showing up to 200 devices. Unknown means missing readings, questionable quality or unconfigured thresholds. Stale/offline coverage is never labelled healthy.</p>
 <div className="workspace"><section><h2>Devices and latest conditions</h2>{!devices.length&&<Empty>{farm?`No sensors registered for ${farm.name} yet. `:'No sensors registered. '}Register a real device and configure its sensor reading types.</Empty>}{devices.map(d=><article className={`card health-${d.health}`} key={d.id}><h3><Link href={`/environment/${d.id}`}>{d.name}</Link></h3><p><strong>{d.health}</strong> · {d.external_device_id} · Last observed: {d.last_seen_at?formatDate(d.last_seen_at):'Never'}</p>{d.metrics.map(c=><p key={c.metric}>{c.metric}: {c.reading?`${c.reading.value} ${c.unit}`:'No readings'} · {c.health}{c.reading&&` · ${formatDate(c.reading.observed_at)}`}</p>)}{d.pen_id&&<Link href={`/pens/${d.pen_id}/location?sensor=${d.id}`}>Locate in pen →</Link>}</article>)}</section>
 {roleHasCapability(m.role,'sensor.manage')&&<section className="panel"><h2>Register sensor</h2><ProductForm action={sensorAction.bind(null,'register')} submit="Register sensor" locations={options} fields={[
 {name:'id',type:'hidden',label:'',value:crypto.randomUUID()},{name:'name',label:'Device name',required:true},{name:'externalDeviceId',label:'External device ID',required:true},{name:'deviceType',label:'Device type',required:true},
 {name:'manufacturer',label:'Manufacturer (optional)'},{name:'model',label:'Model (optional)'},{name:'staleAfterMinutes',label:'Stale after (minutes)',type:'number',required:true,value:'15'},{name:'offlineAfterMinutes',label:'Offline after (minutes)',type:'number',required:true,value:'60'}]}
 initial={farm?{farmId:farm.id}:{}}/></section>}</div></>;
}
