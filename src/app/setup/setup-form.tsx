"use client";
import Link from "next/link";
import { useActionState,useState } from "react";
import { speciesProfiles,resolveSpeciesProfile } from "../../domain/species";
import { farmProfileAction } from "../farm-profile-actions";
import { FarmLocationFields } from "../farm-location-fields";
const steps=["Farm","Location","Livestock","Areas","Automation"];
export function SetupForm({requestId}:{requestId:string}) {
  const [state,action,pending]=useActionState(farmProfileAction.bind(null,"setup"),{error:"",values:{},attempt:0});
  const [areas,setAreas]=useState<{species:string;name:string;quantity:number}[]>([]);
  const [other,setOther]=useState("");
  const add=(species:string)=>{if(species.trim()&&!areas.some(a=>a.species===species))setAreas([...areas,{species,name:`${resolveSpeciesProfile(species).areaLabel} ${areas.length+1}`,quantity:0}]);};
  const activeStep=areas.length>0?3:2;
  return <form action={action} className="record-form onboarding-form">
    <ol className="onboarding-progress" aria-label="Setup steps">
      {steps.map((s,i)=><li key={s} className={i<=activeStep?"done":undefined}><span className="onboarding-step-number">{i+1}</span>{s}</li>)}
    </ol>
    <input type="hidden" name="id" value={requestId}/><input type="hidden" name="areas" value={JSON.stringify(areas)}/>
    <section className="onboarding-step" aria-labelledby="step-farm">
      <h2 id="step-farm" className="onboarding-step-title">1 · Tell us about your farm</h2>
      <label>Farm / site name<input name="name" required maxLength={120}/></label>
    </section>
    <section className="onboarding-step" aria-labelledby="step-location">
      <h2 id="step-location" className="onboarding-step-title">2 · Where is it?</h2>
      <FarmLocationFields/>
    </section>
    <section className="onboarding-step" aria-labelledby="step-livestock">
      <h2 id="step-livestock" className="onboarding-step-title">3 · What livestock do you rear?</h2>
      <fieldset><legend className="sr-only">Livestock</legend><p>Select more than one. Leave empty to add livestock later.</p>
        <div className="species-checkbox-grid">
          {speciesProfiles.map(p=><label key={p.key} className="species-checkbox"><input type="checkbox" checked={areas.some(a=>a.species===p.key)} onChange={e=>e.target.checked?add(p.key):setAreas(areas.filter(a=>a.species!==p.key))}/>{p.label}</label>)}
        </div>
        <label>Other livestock<input value={other} maxLength={80} onChange={e=>setOther(e.target.value)}/></label><button type="button" onClick={()=>{add(other.trim());setOther("");}}>Add other livestock</button>
      </fieldset>
    </section>
    {areas.length>0&&<section className="onboarding-step" aria-labelledby="step-areas">
      <h2 id="step-areas" className="onboarding-step-title">4 · Starting areas</h2>
      {areas.map((a,i)=>{const p=resolveSpeciesProfile(a.species);return <fieldset key={a.species}><legend>{p.label} · starting {p.groupLabel.toLowerCase()}</legend>
        <label>{p.areaLabel} name<input required maxLength={120} value={a.name} onChange={e=>setAreas(areas.map((v,j)=>j===i?{...v,name:e.target.value}:v))}/></label>
        <label>Starting quantity<input type="number" min={0} max={2147483647} required step={1} value={a.quantity} onChange={e=>setAreas(areas.map((v,j)=>j===i?{...v,quantity:Number(e.target.value)}:v))}/></label>
        <small>Zero means no opening record. A positive quantity creates an official manual opening balance.</small>
      </fieldset>;})}
    </section>}
    <section className="onboarding-step onboarding-step-optional" aria-labelledby="step-automation">
      <h2 id="step-automation" className="onboarding-step-title">5 · Automation <span className="badge onboarding-optional-badge">Optional — not required to finish</span></h2>
      <label>Do you have Crest sensors or monitoring devices?<select name="sensors"><option value="not_now">Not now</option><option value="later">Set up later</option><option value="connect">Yes, connect after setup</option></select></label>
      <p className="hint">Choosing a device option does not activate automation. Your farm remains fully usable with manual records.</p>
    </section>
    {state.error&&<p role="alert" className="error">{state.error}</p>}<button disabled={pending}>{pending?"Saving…":"Create farm and get started"}</button><Link href="/">Back to my farms</Link>
  </form>;
}
