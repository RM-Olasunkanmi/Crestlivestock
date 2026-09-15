"use client";
import { useState, useCallback } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import type { Map as LeafletMap } from "leaflet";
import { divIcon } from "leaflet";
import "leaflet/dist/leaflet.css";

const pinIcon = divIcon({
  className: "map-picker-pin",
  html: "<span>📍</span>",
  iconSize: [28, 28],
  iconAnchor: [14, 26],
});

type SearchResult = { display_name: string; lat: string; lon: string };

function ClickToPlace({ onPlace }: { onPlace: (lat: number, lng: number) => void }) {
  useMapEvents({ click(e) { onPlace(e.latlng.lat, e.latlng.lng); } });
  return null;
}

/**
 * A search-or-drop-pin map picker. Emits a confirmed lat/lng via `onConfirm`; the caller decides
 * what to do with it (this component never persists anything itself).
 */
export function MapPicker({ initialLat, initialLng, onConfirm }: { initialLat?: number; initialLng?: number; onConfirm: (lat: number, lng: number) => void }) {
  const startLat = initialLat ?? 9.082; // Nigeria's approximate geographic center as a neutral default
  const startLng = initialLng ?? 8.6753;
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(initialLat != null && initialLng != null ? { lat: initialLat, lng: initialLng } : null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [map, setMap] = useState<LeafletMap | null>(null);

  const place = useCallback((lat: number, lng: number) => { setPosition({ lat, lng }); setResults([]); }, []);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`, { headers: { Accept: "application/json" } });
      const data: SearchResult[] = res.ok ? await res.json() : [];
      setResults(data);
    } catch { setResults([]); }
    finally { setSearching(false); }
  }

  function chooseResult(r: SearchResult) {
    const lat = Number(r.lat), lng = Number(r.lon);
    place(lat, lng);
    map?.flyTo([lat, lng], 15);
  }

  return <div className="map-picker">
    <form className="inline-form map-picker-search" onSubmit={search}>
      <label className="sr-only" htmlFor="map-picker-query">Search for a place</label>
      <input id="map-picker-query" placeholder="Search for a town, city or landmark" value={query} onChange={e => setQuery(e.target.value)} />
      <button type="submit" disabled={searching}>{searching ? "Searching…" : "Search"}</button>
    </form>
    {results.length > 0 && <ul className="map-picker-results">
      {results.map(r => <li key={`${r.lat}-${r.lon}`}><button type="button" onClick={() => chooseResult(r)}>{r.display_name}</button></li>)}
    </ul>}
    <div className="map-picker-canvas">
      <MapContainer center={[startLat, startLng]} zoom={position ? 15 : 6} style={{ height: "320px", width: "100%" }} ref={setMap}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <ClickToPlace onPlace={place} />
        {position && <Marker position={[position.lat, position.lng]} icon={pinIcon} draggable eventHandlers={{ dragend(e) { const m = e.target.getLatLng(); place(m.lat, m.lng); } }} />}
      </MapContainer>
    </div>
    <p className="hint">Tap the map to drop a pin, or drag the pin to adjust it. Search is optional.</p>
    <button type="button" disabled={!position} onClick={() => position && onConfirm(position.lat, position.lng)}>Use this location</button>
  </div>;
}
