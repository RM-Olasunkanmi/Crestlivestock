"use client";
import { useActionState,useState } from "react";
import dynamic from "next/dynamic";
import { recordGeographyAction } from "./product-actions";
const MapPicker=dynamic(()=>import("./map-picker").then(m=>m.MapPicker),{ssr:false,loading:()=><p className="hint">Loading map…</p>});
export function FarmPointForm({farmId,requestId,now}:{farmId:string;requestId:string;now:string}){
 const [state,action,pending]=useActionState(recordGeographyAction,{error:"",values:{},attempt:0});
 const [latitude,setLatitude]=useState("");const [longitude,setLongitude]=useState("");const [accuracy,setAccuracy]=useState("");const [acquiredAt,setAcquiredAt]=useState(now);const [method,setMethod]=useState("Manual location entry");const [message,setMessage]=useState("");const [locating,setLocating]=useState(false);
 const [mode,setMode]=useState<"choose"|"map"|"manual">("choose");
 function locate(){if(!navigator.geolocation){setMessage("Location is unavailable. Enter a location manually or map later.");return;}setLocating(true);setMessage("Finding your location…");navigator.geolocation.getCurrentPosition(p=>{setLatitude(String(p.coords.latitude));setLongitude(String(p.coords.longitude));setAccuracy(p.coords.accuracy>0?String(p.coords.accuracy):"");setAcquiredAt(new Date(p.timestamp).toISOString());setMethod("Browser device location");setMessage("Location captured. Confirm you are at the farm before saving.");setLocating(false);},()=>{setMessage("Location could not be captured. Enter manually or map later.");setLocating(false);},{enableHighAccuracy:true,timeout:20000,maximumAge:0});}
 function manual(){setMethod("Manual location entry");setAccuracy("");setAcquiredAt(new Date().toISOString());}
 function fromMap(lat:number,lng:number){setLatitude(String(lat));setLongitude(String(lng));setAccuracy("");setAcquiredAt(new Date().toISOString());setMethod("Picked on map");setMessage("Location picked on map. Confirm you are at the farm before saving.");}
 const hasPoint=latitude!==""&&longitude!=="";
 return <section className="panel"><h2>Add farm location</h2><p>Precise locations are private operational records. Phone accuracy varies; this is not a land survey.</p>
 {mode==="choose"&&<div className="location-picker-options">
   <button type="button" disabled={locating} onClick={()=>{setMode("choose");locate();}}>Use my location</button>
   <button type="button" onClick={()=>setMode("map")}>Pick on map</button>
   <button type="button" onClick={()=>setMode("manual")}>Enter manually</button>
 </div>}
 <p role="status">{message}</p>
 {mode==="map"&&<MapPicker onConfirm={(lat,lng)=>{fromMap(lat,lng);setMode("choose");}}/>}
 <form action={action} className="record-form"><input name="id" type="hidden" value={requestId}/><input name="farmId" type="hidden" value={farmId}/><input name="featureType" type="hidden" value="farm_location"/><input name="name" type="hidden" value="Farm location"/><input name="geometry" type="hidden" value={JSON.stringify({type:"Point",coordinates:[longitude===""?null:Number(longitude),latitude===""?null:Number(latitude)]})}/><input name="source" type="hidden" value="Manual Crest Livestock location capture"/><input name="captureMethod" type="hidden" value={method}/><input name="acquiredAt" type="hidden" value={acquiredAt}/><input name="accuracyM" type="hidden" value={accuracy}/>
 {hasPoint&&mode!=="manual"&&<p>Location set: {Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)}{accuracy&&<> · accuracy {Number(accuracy).toFixed(1)} m</>}</p>}
 <details open={mode==="manual"}><summary>Technical details / enter manually</summary>
   <fieldset><legend>Enter Location Manually</legend><label>Latitude<input name="latitude" type="number" required min={-90} max={90} step="any" value={latitude} onChange={e=>{setLatitude(e.target.value);manual();}}/></label><label>Longitude<input name="longitude" type="number" required min={-180} max={180} step="any" value={longitude} onChange={e=>{setLongitude(e.target.value);manual();}}/></label></fieldset>
 </details>
 {state.error&&<p role="alert" className="error">{state.error}</p>}<button disabled={pending||locating||!hasPoint}>Save private farm location</button><small>Corrections append a new location record; previous locations remain as evidence. Saving requires connectivity.</small></form></section>;
}
