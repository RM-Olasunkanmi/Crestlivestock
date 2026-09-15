"use client";
import { useState } from "react";
import { regionsForCountry, seededCountries, lgasForState } from "../domain/administrative-geography";

/**
 * Buyer-facing search/location bar for /marketplace. A plain GET form (no client fetch): every
 * filter is a query param so results stay a shareable, server-rendered URL. State/LGA reuse the
 * same Nigeria-aware cascade as farm setup (`farm-location-fields.tsx`) instead of free text.
 *
 * Radius/"use my location" search is deliberately NOT offered here: listings only carry
 * seller-approved state/LGA text, never a coordinate (docs/MARKET_LOCATION_PRIVACY.md), so there
 * is nothing honest to measure a radius against yet. The control below says so instead of faking
 * a distance filter.
 */
export function MarketFilters({ values, speciesOptions }: { values: Record<string, string>; speciesOptions: readonly string[] }) {
  const [country, setCountry] = useState(values.country || "Nigeria");
  const [region, setRegion] = useState(values.region ?? "");
  const code = seededCountries.find(c => c.name.toLowerCase() === country.toLowerCase())?.code ?? "";
  const isNigeria = code === "NG";
  return <form className="market-filters" role="search" aria-label="Search the market">
    <label className="market-search-field">
      <span className="sr-only">Search products</span>
      <input name="search" type="search" placeholder="Search products... (e.g. goats, eggs, broilers)" defaultValue={values.search} maxLength={160} />
    </label>
    <button type="submit">Search</button>
    <details className="market-filters-more" open={Boolean(values.region || values.district || values.species)}>
      <summary>Filters</summary>
      <div className="market-filters-grid">
        <label>Species<select name="species" defaultValue={values.species}>
          <option value="">Any species</option>
          {speciesOptions.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select></label>
        <label>Country<input name="country" value={country} onChange={e => { setCountry(e.target.value); setRegion(""); }} list="market-countries" maxLength={120} /></label>
        <datalist id="market-countries">{seededCountries.map(c => <option key={c.code} value={c.name} />)}</datalist>
        {isNigeria
          ? <label>State<select name="region" value={region} onChange={e => setRegion(e.target.value)}>
              <option value="">Any state</option>
              {regionsForCountry(code).map(r => <option key={r} value={r}>{r}</option>)}
            </select></label>
          : <label>State / Region<input name="region" value={region} onChange={e => setRegion(e.target.value)} maxLength={120} /></label>}
        {isNigeria && <label>LGA<select name="district" defaultValue={values.district} disabled={!region}>
          <option value="">Any LGA</option>
          {lgasForState(region).map(d => <option key={d} value={d}>{d}</option>)}
        </select></label>}
        <label className="market-radius-field">Distance
          <select disabled defaultValue="">
            <option value="">Any distance</option>
            <option>10 km</option><option>25 km</option><option>50 km</option><option>100 km</option>
          </select>
          <small className="hint">Nearby/radius search needs a listing location more precise than sellers currently publish. Coming later -- filter by state/LGA for now.</small>
        </label>
      </div>
    </details>
  </form>;
}
