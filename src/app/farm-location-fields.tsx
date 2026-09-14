"use client";
import { useId, useState } from "react";
import { regionsForCountry, seededCountries, lgasByState } from "../domain/administrative-geography";
export function FarmLocationFields({values={}}:{values?:Record<string,string>}) {
  const id=useId(); const [country,setCountry]=useState(values.country??""); const [region,setRegion]=useState(values.adminRegion??"");
  const code=seededCountries.find(c=>c.name.toLowerCase()===country.toLowerCase()||c.code===country.toUpperCase())?.code??country;
  return <fieldset><legend>Where is your farm? (optional)</legend>
    <label>Country<input name="country" value={country} onChange={e=>{setCountry(e.target.value);setRegion("");}} list={`${id}-countries`} maxLength={120}/></label>
    <datalist id={`${id}-countries`}>{seededCountries.map(c=><option key={c.code} value={c.name}/>)}</datalist>
    <label>State / Region<input name="adminRegion" value={region} onChange={e=>setRegion(e.target.value)} list={`${id}-regions`} maxLength={120}/></label>
    <datalist id={`${id}-regions`}>{regionsForCountry(code).map(r=><option key={r} value={r}/>)}</datalist>
    <label>LGA / District<input key={`${country}-${region}`} name="adminDistrict" defaultValue={country===values.country&&region===values.adminRegion?values.adminDistrict:""} list={`${id}-districts`} maxLength={120}/></label>
    <datalist id={`${id}-districts`}>{(code==="NG"?lgasByState[region]??[]:[]).map(d=><option key={d} value={d}/>)}</datalist>
    <label>Community / locality<input name="locality" defaultValue={values.locality} maxLength={120}/></label>
    <p className="hint">Any country is supported. Type your district if it is not listed. Map Farm Later: precise location and boundaries can be added after setup.</p>
  </fieldset>;
}
