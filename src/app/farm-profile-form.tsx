"use client";
import { useActionState } from "react";
import { FarmLocationFields } from "./farm-location-fields";
import { farmProfileAction } from "./farm-profile-actions";
export function FarmProfileForm({farmId,values,species}:{farmId:string;values:Record<string,string>;species:string[]}) {
 const [state,action,pending]=useActionState(farmProfileAction.bind(null,"profile"),{error:"",values,attempt:0});
 return <form action={action} className="record-form"><input name="farmId" type="hidden" value={farmId}/>{species.map(s=><input key={s} name="species" type="hidden" value={s}/>)}<FarmLocationFields values={values}/>{state.error&&<p role="alert">{state.error}</p>}<button disabled={pending}>Save farm location</button></form>;
}
export function FarmAccessForm({userId,restricted,farmIds,farms}:{userId:string;restricted:boolean;farmIds:string[];farms:{id:string;name:string}[]}){
 const [state,action,pending]=useActionState(farmProfileAction.bind(null,"access"),{error:"",values:{},attempt:0});
 return <form action={action} className="record-form"><input name="userId" type="hidden" value={userId}/><label>Farm access<select name="restricted" defaultValue={String(restricted)}><option value="false">All organization farms</option><option value="true">Only selected farms</option></select></label>{farms.map(f=><label key={f.id}><input type="checkbox" name="farmId" value={f.id} defaultChecked={farmIds.includes(f.id)}/>{f.name}</label>)}<small>Selecting no farms with restricted access denies all farm operations.</small>{state.error&&<p role="alert">{state.error}</p>}<button disabled={pending}>Save farm access</button></form>;
}
