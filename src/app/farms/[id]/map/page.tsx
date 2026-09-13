import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ZodError } from 'zod';
import { resolveContext } from '../../../../server/context';
import { database } from '../../../../server/database';
import { DomainError } from '../../../../server/livestock';
import { GeographyService } from '../../../../server/geography';
import { TaskService } from '../../../../server/tasks';
import { roleHasCapability } from '../../../../domain/auth';
import { featureTypes } from '../../../../domain/geography';
import { ProductForm } from '../../../product-form';
import { recordGeographyAction } from '../../../product-actions';
import { Heading,Empty,formatDate } from '../../../view-components';
export default async function FarmMapPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const {membership:m,service}=await resolveContext();const {farm}=await service.farm(id).catch(e=>{if(e instanceof DomainError||e instanceof ZodError)notFound();throw e;});
 const features=await new GeographyService(database(),m.organizationId,m.userId).list(id);const options=await new TaskService(database(),m.organizationId,m.userId).options();
 const points=features.flatMap(f=>f.geometry.type==='Point'?[f.geometry.coordinates]:f.geometry.type==='Polygon'?f.geometry.coordinates[0]:f.geometry.coordinates);
 const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
 const x=(n:number)=>40+(n-minX)/(maxX-minX||0.001)*520;const y=(n:number)=>360-(n-minY)/(maxY-minY||0.001)*320;
 return <><Link href={`/farms/${id}`}>← Farm</Link><Heading eyebrow="GLOBAL FARM GEOGRAPHY" title={`${farm.name} · Operational map`} detail="Imported WGS84 longitude/latitude evidence, separate from indoor pen coordinates. No invented GPS precision."/>
 {!features.length?<Empty>No geographic features recorded.</Empty>:<section className="panel"><svg className="pen-map" viewBox="0 0 600 400" role="img" aria-label="Geographic overview; numbered features link to the evidence list below">{features.map((f,i)=>{const g=f.geometry;const p=g.type==='Point'?g.coordinates:g.type==='Polygon'?g.coordinates[0][0]:g.coordinates[0];return <g key={f.id}>{g.type==='Point'?<circle cx={x(p[0])} cy={y(p[1])} r="6" fill="#17613c"/>:g.type==='Polygon'?<polygon points={g.coordinates[0].map(p=>`${x(p[0])},${y(p[1])}`).join(' ')} fill="#17613c22" stroke="#17613c"/>:<polyline points={g.coordinates.map(p=>`${x(p[0])},${y(p[1])}`).join(' ')} fill="none" stroke="#946200" strokeWidth="3"/>}<text x={x(p[0])+8} y={y(p[1])-8}>{i+1}</text></g>;})}</svg><p className="hint">Coordinate overview only; axes are fitted independently. Not a distance/area tool or navigation basemap. Latest 100 features; see numbered operational links below.</p></section>}
 <div className="workspace"><section>{features.map((f,i)=><article className="card" key={f.id}><h2>{i+1}. {f.name}</h2><p>{f.feature_type} · EPSG:{f.srid}</p><p>Source: {f.source} · Acquired {formatDate(f.acquired_at)} · {f.capture_method}</p><p>Reported accuracy: {f.accuracy_m===null?'Unknown':`${f.accuracy_m} m`}</p>{f.pen_id&&<Link href={`/pens/${f.pen_id}/location`}>Open pen field location →</Link>}{f.zone_id&&!f.pen_id&&<Link href={`/zones/${f.zone_id}`}>Open zone →</Link>}</article>)}</section>
 {roleHasCapability(m.role,'spatial.manage')&&<section className="panel"><h2>Record geographic evidence</h2><p>GeoJSON geometry only: Point, LineString, or single-ring Polygon. Maximum 500 vertices. Source and acquisition metadata are required. Geometry is immutable; correction/supersession tooling is deferred.</p><ProductForm action={recordGeographyAction} submit="Record geographic feature" locations={{...options,farms:options.farms.filter(f=>f.id===id)}} initial={{farmId:id}} fields={[{name:'id',type:'hidden',label:'',value:crypto.randomUUID()},{name:'name',label:'Feature name',required:true},{name:'featureType',label:'Feature type',options:featureTypes.map(v=>({value:v,label:v.replaceAll('_',' ')}))},{name:'geometry',label:'GeoJSON geometry (EPSG:4326)',type:'textarea',required:true,maxLength:100000},{name:'source',label:'Source / survey reference',required:true,maxLength:500},{name:'acquiredAt',label:'Acquired at (UTC)',type:'datetime-local',step:'1',required:true},{name:'captureMethod',label:'Capture method',required:true},{name:'accuracyM',label:'Reported accuracy (metres, only if known)',type:'number',step:'any'}]}/></section>}</div></>;
}
