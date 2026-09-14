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
import { FarmPointForm } from '../../../farm-point-form';
export default async function FarmMapPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{near?:string}>}){
 const {id}=await params;const {near}=await searchParams;const {membership:m,service}=await resolveContext();const {farm}=await service.farm(id).catch(e=>{if(e instanceof DomainError||e instanceof ZodError)notFound();throw e;});
 const geo=new GeographyService(database(),m.organizationId,m.userId);
 const features=await geo.list(id);const options=await new TaskService(database(),m.organizationId,m.userId).options();
 // Real spatial extent (PostGIS ST_Extent when available, JS bbox fallback otherwise) drives the map
 // viewport, instead of the SVG independently re-deriving its own bbox from the same rows.
 const extent=await geo.extentOfFarm(id);
 const counts=await geo.countByType(id);
 const nearSource=near?features.find(f=>f.id===near):undefined;
 const nearestPoint=nearSource?(nearSource.geometry.type==='Point'?nearSource.geometry.coordinates:nearSource.geometry.type==='Polygon'?nearSource.geometry.coordinates[0][0]:nearSource.geometry.coordinates[0]):undefined;
 const nearest=nearestPoint?await geo.nearestFeatures(id,nearestPoint,5):[];
 const {minLon,minLat,maxLon,maxLat}=extent??{minLon:0,minLat:0,maxLon:1,maxLat:1};
 const x=(n:number)=>40+(n-minLon)/(maxLon-minLon||0.001)*520;const y=(n:number)=>360-(n-minLat)/(maxLat-minLat||0.001)*320;
  return <><Link href={`/farms/${id}`}>← Farm · Map Farm Later</Link><Heading eyebrow="FARM MAP" title={`${farm.name} · Operational map`} detail="Add locations and boundaries as your farm grows. Exact operational locations stay private."/>
  {roleHasCapability(m.role,'spatial.manage')&&<FarmPointForm farmId={id} requestId={crypto.randomUUID()} now={new Date().toISOString()}/>}
 {!features.length?<Empty>No geographic features recorded.</Empty>:<section className="panel"><svg className="pen-map" viewBox="0 0 600 400" role="img" aria-label="Geographic overview; numbered features link to the evidence list below">{features.map((f,i)=>{const g=f.geometry;const p=g.type==='Point'?g.coordinates:g.type==='Polygon'?g.coordinates[0][0]:g.coordinates[0];return <g key={f.id}>{g.type==='Point'?<circle cx={x(p[0])} cy={y(p[1])} r="6" fill={f.id===near?'#c1440e':'#17613c'}/>:g.type==='Polygon'?<polygon points={g.coordinates[0].map(p=>`${x(p[0])},${y(p[1])}`).join(' ')} fill="#17613c22" stroke="#17613c"/>:<polyline points={g.coordinates.map(p=>`${x(p[0])},${y(p[1])}`).join(' ')} fill="none" stroke="#946200" strokeWidth="3"/>}<text x={x(p[0])+8} y={y(p[1])-8}>{i+1}</text></g>;})}</svg><p className="hint">Extent fitted from {extent?'the recorded spatial extent':'a default viewport (no features yet)'}; not a distance/area tool or navigation basemap. Latest 100 features; see numbered operational links below.</p>
 {!!Object.keys(counts).length&&<p className="hint">By type: {Object.entries(counts).map(([t,n])=>`${t.replaceAll('_',' ')} (${n})`).join(' · ')}</p>}</section>}
 {nearSource&&<section className="panel"><h2>Nearest infrastructure to {nearSource.name}</h2>{!nearest.length?<Empty>No other infrastructure features recorded on this farm.</Empty>:<ol>{nearest.map(f=><li key={f.id}>{f.name} ({f.feature_type.replaceAll('_',' ')}) · {(f.distanceM/1000).toFixed(2)} km</li>)}</ol>}</section>}
 <div className="workspace"><section>{features.map((f,i)=><article className="card" key={f.id}><h2>{i+1}. {f.name}</h2><p>{f.feature_type.replaceAll('_',' ')}</p><details className="hint"><summary>Technical details</summary><p>Coordinate reference: EPSG:{f.srid}</p></details><p>Source: {f.source} · Acquired {formatDate(f.acquired_at)} · {f.capture_method}</p><p>Reported accuracy: {f.accuracy_m===null?'Unknown':`${f.accuracy_m} m`}</p>{f.pen_id&&<Link href={`/pens/${f.pen_id}/location`}>Open pen field location →</Link>}{f.zone_id&&!f.pen_id&&<Link href={`/zones/${f.zone_id}`}>Open zone →</Link>}{!['farm_boundary','zone_boundary'].includes(f.feature_type)&&<Link href={`/farms/${id}/map?near=${f.id}`}>Show nearest infrastructure →</Link>}</article>)}</section>
 {roleHasCapability(m.role,'spatial.manage')&&<section className="panel"><h2>Record geographic evidence</h2><p>Describe a farm boundary or mapped area as a point, line, or single-ring shape (maximum 500 points). Source and acquisition details are required. Once recorded, a shape is permanent; correction/supersession tooling is deferred.</p><details className="hint"><summary>Technical details</summary><p>The mapped area field accepts GeoJSON geometry (Point, LineString or Polygon) in coordinate reference EPSG:4326.</p></details><ProductForm action={recordGeographyAction} submit="Record geographic feature" locations={{...options,farms:options.farms.filter(f=>f.id===id)}} initial={{farmId:id}} fields={[{name:'id',type:'hidden',label:'',value:crypto.randomUUID()},{name:'name',label:'Feature name',required:true},{name:'featureType',label:'Feature type',options:featureTypes.map(v=>({value:v,label:v.replaceAll('_',' ')}))},{name:'geometry',label:'Mapped area (farm boundary shape)',type:'textarea',required:true,maxLength:100000},{name:'source',label:'Source / survey reference',required:true,maxLength:500},{name:'acquiredAt',label:'Acquired at (UTC)',type:'datetime-local',step:'1',required:true},{name:'captureMethod',label:'Capture method',required:true},{name:'accuracyM',label:'Reported accuracy (metres, only if known)',type:'number',step:'any'}]}/></section>}</div></>;
}
