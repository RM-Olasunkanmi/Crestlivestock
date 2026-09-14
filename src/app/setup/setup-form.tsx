"use client";
import Link from "next/link";
import { useActionState,useState } from "react";
import { speciesProfiles,resolveSpeciesProfile } from "../../domain/species";
import { farmProfileAction } from "../farm-profile-actions";
import { FarmLocationFields } from "../farm-location-fields";
export function SetupForm({requestId}:{requestId:string}) {
  const [state,action,pending]=useActionState(farmProfileAction.bind(null,"setup"),{error:"",values:{},attempt:0});
  const [areas,setAreas]=useState<{species:string;name:string;quantity:number}[]>([]);
  const [other,setOther]=useState("");
  const add=(species:string)=>{if(species.trim()&&!areas.some(a=>a.species===species))setAreas([...areas,{species,name:`${resolveSpeciesProfile(species).areaLabel} ${areas.length+1}`,quantity:0}]);};
  return <form action={action} className="record-form">
    <input type="hidden" name="id" value={requestId}/><input type="hidden" name="areas" value={JSON.stringify(areas)}/>
    <label>Farm / site name<input name="name" required maxLength={120}/></label>
    <FarmLocationFields/>
    <fieldset><legend>What livestock do you rear?</legend><p>Select more than one. Leave empty to add livestock later.</p>
      {speciesProfiles.map(p=><label key={p.key}><input type="checkbox" checked={areas.some(a=>a.species===p.key)} onChange={e=>e.target.checked?add(p.key):setAreas(areas.filter(a=>a.species!==p.key))}/>{p.label}</label>)}
      <label>Other livestock<input value={other} maxLength={80} onChange={e=>setOther(e.target.value)}/></label><button type="button" onClick={()=>{add(other.trim());setOther("");}}>Add other livestock</button>
    </fieldset>
    {areas.map((a,i)=>{const p=resolveSpeciesProfile(a.species);return <fieldset key={a.species}><legend>{p.label} · starting {p.groupLabel.toLowerCase()}</legend>
      <label>{p.areaLabel} name<input required maxLength={120} value={a.name} onChange={e=>setAreas(areas.map((v,j)=>j===i?{...v,name:e.target.value}:v))}/></label>
      <label>Starting quantity<input type="number" min={0} max={2147483647} required step={1} value={a.quantity} onChange={e=>setAreas(areas.map((v,j)=>j===i?{...v,quantity:Number(e.target.value)}:v))}/></label>
      <small>Zero means no opening record. A positive quantity creates an official manual opening balance.</small>
    </fieldset>;})}
    <label>Do you have Crest sensors or monitoring devices?<select name="sensors"><option value="not_now">Not now</option><option value="later">Set up later</option><option value="connect">Yes, connect after setup</option></select></label>
    <p>Choosing a device option does not activate automation. Your farm remains fully usable with manual records.</p>
    {state.error&&<p role="alert" className="error">{state.error}</p>}<button disabled={pending}>{pending?"Saving…":"Create farm and get started"}</button><Link href="/">Back to my farms</Link>
  </form>;
}
