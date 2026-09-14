"use client";
import { useActionState, useState } from "react";
export type ProductState = {error:string;values:Record<string,string>;attempt:number};
export type ProductField = {name:string;label:string;type?:string;required?:boolean;value?:string;options?:{value:string;label:string}[];step?:string;maxLength?:number};
export type Locations = {farms:{id:string;name:string}[];zones:{id:string;name:string;farm_id:string}[];pens:{id:string;name:string;zone_id:string}[]};
function LocationFields({options,values}:{options:Locations;values:Record<string,string>}) {
  const [farm,setFarm]=useState(values.farmId??""); const [zone,setZone]=useState(values.zoneId??""); const [pen,setPen]=useState(values.penId??"");
  return <><label>Farm<select aria-label="Farm" name="farmId" required value={farm} onChange={e=>{setFarm(e.target.value);setZone("");setPen("");}}><option value="">Choose farm</option>{options.farms.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
    <label>Zone (optional)<select aria-label="Zone (optional)" name="zoneId" value={zone} onChange={e=>{setZone(e.target.value);setPen("");}}><option value="">Whole farm</option>{options.zones.filter(z=>z.farm_id===farm).map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
    <label>Location (optional)<select aria-label="Location (optional)" name="penId" value={pen} onChange={e=>setPen(e.target.value)}><option value="">Whole selected location</option>{options.pens.filter(p=>p.zone_id===zone).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></>;
}
export function ProductForm({action,fields,submit,locations,initial={}}:{action:(state:ProductState,data:FormData)=>Promise<ProductState>;fields:ProductField[];submit:string;locations?:Locations;initial?:Record<string,string>}) {
  const [state,formAction,pending]=useActionState(action,{error:"",values:initial,attempt:0});
  return <form key={state.attempt} action={formAction} className="record-form" aria-busy={pending}>
    {locations && <LocationFields options={locations} values={state.values}/>}
    {fields.map(f=>f.type==='hidden'?<input key={f.name} type="hidden" name={f.name} value={f.value??""}/>:<label key={f.name}>{f.label}
      {f.options?<select aria-label={f.label} name={f.name} required={f.required} defaultValue={state.values[f.name]??f.value??""}>{f.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
      :f.type==='textarea'?<textarea name={f.name} required={f.required} maxLength={f.maxLength??4000} defaultValue={state.values[f.name]??f.value??""}/>
      :<input name={f.name} type={f.type??"text"} required={f.required} step={f.step} maxLength={f.maxLength??200} defaultValue={state.values[f.name]??f.value??""}/>}</label>)}
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <button disabled={pending} type="submit">{pending?"Saving…":submit}</button>
  </form>;
}
