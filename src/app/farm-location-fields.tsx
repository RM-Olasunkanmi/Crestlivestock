"use client";
import { useId, useState } from "react";
import { regionsForCountry, seededCountries, lgasForState } from "../domain/administrative-geography";
export function FarmLocationFields({values={}}:{values?:Record<string,string>}) {
  const id=useId(); const [country,setCountry]=useState(values.country??""); const [region,setRegion]=useState(values.adminRegion??""); const [district,setDistrict]=useState(country===values.country?values.adminDistrict??"":"");
  const code=seededCountries.find(c=>c.name.toLowerCase()===country.toLowerCase()||c.code===country.toUpperCase())?.code??country;
  const isNigeria=code==="NG";
  const lgas=isNigeria?lgasForState(region):[];
  return <fieldset><legend>Where is your farm? (optional)</legend>
    <label>Country<input name="country" value={country} onChange={e=>{setCountry(e.target.value);setRegion("");setDistrict("");}} list={`${id}-countries`} maxLength={120}/></label>
    <datalist id={`${id}-countries`}>{seededCountries.map(c=><option key={c.code} value={c.name}/>)}</datalist>
    {isNigeria
      ? <label>State<select name="adminRegion" value={region} onChange={e=>{setRegion(e.target.value);setDistrict("");}}>
          <option value="">Select a state</option>
          {regionsForCountry(code).map(r=><option key={r} value={r}>{r}</option>)}
        </select></label>
      : <>
          <label>State / Region<input name="adminRegion" value={region} onChange={e=>setRegion(e.target.value)} list={`${id}-regions`} maxLength={120}/></label>
          <datalist id={`${id}-regions`}>{regionsForCountry(code).map(r=><option key={r} value={r}/>)}</datalist>
        </>}
    {isNigeria
      ? <label>LGA<select name="adminDistrict" value={district} onChange={e=>setDistrict(e.target.value)} disabled={!region}>
          <option value="">{region?"Select an LGA":"Select a state first"}</option>
          {lgas.map(d=><option key={d} value={d}>{d}</option>)}
        </select></label>
      : <label>LGA / District<input key={`${country}-${region}`} name="adminDistrict" defaultValue={country===values.country&&region===values.adminRegion?values.adminDistrict:""} maxLength={120}/></label>}
    <label>Community / locality<input name="locality" defaultValue={values.locality} maxLength={120}/></label>
    <p className="hint">Any country is supported. For Nigeria, choose your state and LGA from the list. Precise location and farm boundaries can be added after setup.</p>
  </fieldset>;
}
