"use client";
import Link from "next/link";
import { useState } from "react";
import type { Layout } from "../../../../server/sensors";
import type { Health } from "../../../../domain/sensors";
export type Marker={id:string;name:string;health:Health;x:number|null;y:number|null;z:number|null;label:string;description:string;readings:string[];referencePhotoUrl:string|null};
export function PenViewer({layout,markers,selected,areaLabel="Pen"}:{layout:Layout;markers:Marker[];selected?:string;areaLabel?:string}){
 const [id,setId]=useState(selected??'');const active=markers.find(m=>m.id===id);
 const w=600,h=400;const scale=Math.min(520/layout.length_m,320/layout.width_m);const x=(n:number)=>40+n*scale;const y=(n:number)=>40+n*scale;
 return <section className="panel"><h2>Local {areaLabel.toLowerCase()} layout</h2><p>{layout.length_m} m × {layout.width_m} m{layout.height_m!==null&&` × ${layout.height_m} m high`} · Grid {layout.grid_interval_m} m</p><p>Origin: {layout.origin_description} · Orientation: {layout.orientation_degrees}° · {layout.reference_label}</p>
 <svg viewBox={`0 0 ${w} ${h}`} className="pen-map" role="group" aria-label="Pen outline, local metre grid and selectable sensors">
 <rect x={x(0)} y={y(0)} width={layout.length_m*scale} height={layout.width_m*scale} fill="none" stroke="currentColor" strokeWidth="2"/>
 {Array.from({length:Math.floor(layout.length_m/layout.grid_interval_m)+1},(_,i)=><line key={`x${i}`} x1={x(i*layout.grid_interval_m)} x2={x(i*layout.grid_interval_m)} y1={y(0)} y2={y(layout.width_m)} stroke="currentColor" opacity=".15"/>)}
 {Array.from({length:Math.floor(layout.width_m/layout.grid_interval_m)+1},(_,i)=><line key={`y${i}`} y1={y(i*layout.grid_interval_m)} y2={y(i*layout.grid_interval_m)} x1={x(0)} x2={x(layout.length_m)} stroke="currentColor" opacity=".15"/>)}
 <text x="40" y="25">Origin (0,0) · X → · Y ↓</text>
 {markers.filter(m=>m.x!==null&&m.y!==null).map(m=><g key={m.id} role="button" tabIndex={0} aria-label={`${m.name}: ${m.health}. ${m.label}`} aria-pressed={id===m.id} onClick={()=>setId(m.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setId(m.id);}}}>
 <circle cx={x(m.x!)} cy={y(m.y!)} r="22" fill="transparent"/><circle cx={x(m.x!)} cy={y(m.y!)} r={id===m.id?12:8} fill={m.health==='critical'?'#b3261e':m.health==='warning'?'#946200':'#17613c'} stroke={id===m.id?'#111':'white'} strokeWidth="3"/><text x={x(m.x!)+14} y={y(m.y!)+4} fontSize="12">{m.label}</text></g>)}
 </svg>
 <div className="cards">{markers.map(m=><button type="button" className={`sensor-select health-${m.health}`} key={m.id} onClick={()=>setId(m.id)} aria-pressed={id===m.id}>{m.name} · {m.health}{m.x===null?' · Location not recorded':''}</button>)}</div>
 {active&&<section className="card" aria-live="polite"><h3>{active.name} · {active.health}</h3><p>{active.x===null?'Location not recorded':`X: ${active.x} m · Y: ${active.y} m · Z: ${active.z===null?'not recorded':`${active.z} m`}`}</p><p>{active.label}: {active.description}</p>{active.readings.map((r,i)=><p key={i}>{r}</p>)}<p><Link href={`/environment/${active.id}`}>Device evidence and tasks →</Link>{active.referencePhotoUrl&&<> · <Link href={active.referencePhotoUrl}>View reference photo →</Link></>}</p></section>}
 <p className="hint">Local coordinates describe this pen, not GPS. Labels and the device list provide a keyboard/touch alternative to markers.</p></section>;
}
