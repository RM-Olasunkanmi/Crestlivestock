import { z } from 'zod';
import { geoFeatureSchema,type Geometry } from '../domain/geography';
import { OperationScope } from './operation-scope';
import type { Sql } from './database';
export type GeoFeature={id:string;farm_id:string;zone_id:string|null;pen_id:string|null;name:string;feature_type:string;geometry:Geometry;srid:number;source:string;acquired_at:Date;capture_method:string;accuracy_m:number|null;created_at:Date};
export type Extent={minLon:number;minLat:number;maxLon:number;maxLat:number};
export type Position=[number,number];

// A feature's PostGIS `geom` column only exists once migration 010 has actually created it (a real
// postgis-capable server; not local PGlite -- see db/migrations/010_postgis_spatial_foundation.sql).
// Checked per-call rather than cached: cheap indexed catalog lookup, and correctness matters more
// than shaving a query given how infrequently these methods run.
async function hasPostgisGeom(tx:Sql):Promise<boolean>{
 return (await tx.query("SELECT 1 FROM information_schema.columns WHERE table_name='farm_geo_features' AND column_name='geom'")).length>0;
}
function ring(g:Geometry):Position[]{return g.type==='Point'?[g.coordinates]:g.type==='Polygon'?g.coordinates[0]:g.coordinates;}
function bboxOf(points:Position[]):Extent{
 return points.reduce((e,[lon,lat])=>({minLon:Math.min(e.minLon,lon),minLat:Math.min(e.minLat,lat),maxLon:Math.max(e.maxLon,lon),maxLat:Math.max(e.maxLat,lat)}),
  {minLon:Infinity,minLat:Infinity,maxLon:-Infinity,maxLat:-Infinity});
}
// Ray-casting point-in-polygon over the single-ring GeoJSON polygons this table allows -- the same
// jsonb-only fallback pglite/no-postgis environments already rely on for shape validation.
function pointInPolygon(point:Position,polygon:Position[]):boolean{
 let inside=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const [xi,yi]=polygon[i],[xj,yj]=polygon[j];
  if(((yi>point[1])!==(yj>point[1]))&&(point[0]<(xj-xi)*(point[1]-yi)/(yj-yi)+xi))inside=!inside;
 }
 return inside;
}
// Haversine great-circle distance in metres -- used only as the no-postgis fallback for
// nearestFeatures; PostGIS's geography cast is the authoritative distance calculation otherwise.
function haversineM(a:Position,b:Position):number{
 const R=6371000,toRad=(d:number)=>d*Math.PI/180;
 const dLat=toRad(b[1]-a[1]),dLon=toRad(b[0]-a[0]);
 const s=Math.sin(dLat/2)**2+Math.cos(toRad(a[1]))*Math.cos(toRad(b[1]))*Math.sin(dLon/2)**2;
 return 2*R*Math.asin(Math.sqrt(s));
}
export class GeographyService extends OperationScope {
 async record(input:unknown){const v=geoFeatureSchema.parse(input);return this.scoped('spatial.manage',async tx=>{await this.scope(tx,v);return (await tx.query<GeoFeature>('INSERT INTO farm_geo_features(id,organization_id,farm_id,zone_id,pen_id,name,feature_type,geometry,srid,source,acquired_at,capture_method,accuracy_m,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *',[v.id,this.organizationId,v.farmId,v.zoneId,v.penId,v.name,v.featureType,JSON.stringify(v.geometry),v.srid,v.source,v.acquiredAt,v.captureMethod,v.accuracyM,this.userId]))[0];});}
 async list(farmId:string){z.uuid().parse(farmId);return this.scoped(null,tx=>tx.query<GeoFeature>('SELECT * FROM farm_geo_features WHERE farm_id=$1 ORDER BY created_at DESC,id LIMIT 100',[farmId]));}

 // Spatial extent of every feature in a farm, for map auto-fit. PostGIS's ST_Extent when available;
 // otherwise a JS bbox over the same jsonb geometry -- same answer, same units (WGS84 degrees, never
 // metres), just computed differently depending on what the server can do.
 async extentOfFarm(farmId:string):Promise<Extent|null>{
  z.uuid().parse(farmId);
  return this.scoped(null,async tx=>{
   if(await hasPostgisGeom(tx)){
    const [row]=await tx.query<{minlon:number|null;minlat:number|null;maxlon:number|null;maxlat:number|null}>(
     "SELECT ST_XMin(ST_Extent(geom)) minlon,ST_YMin(ST_Extent(geom)) minlat,ST_XMax(ST_Extent(geom)) maxlon,ST_YMax(ST_Extent(geom)) maxlat FROM farm_geo_features WHERE farm_id=$1",[farmId]);
    return row?.minlon==null?null:{minLon:row.minlon,minLat:row.minlat!,maxLon:row.maxlon!,maxLat:row.maxlat!};
   }
   const rows=await tx.query<{geometry:Geometry}>('SELECT geometry FROM farm_geo_features WHERE farm_id=$1',[farmId]);
   if(rows.length===0)return null;
   return bboxOf(rows.flatMap(r=>ring(r.geometry)));
  });
 }

 // Farm/zone boundary polygons (feature_type farm_boundary/zone_boundary) that spatially contain
 // `point`. This proves spatial containment only -- never legal/cadastral ownership (see
 // docs/SPATIAL_ARCHITECTURE.md). PostGIS ST_Contains when available; otherwise JS ray-casting over
 // the same polygons.
 async withinFarmBoundary(farmId:string,point:Position):Promise<GeoFeature[]>{
  z.uuid().parse(farmId);
  const [lon,lat]=z.tuple([z.number().finite().min(-180).max(180),z.number().finite().min(-90).max(90)]).parse(point);
  return this.scoped(null,async tx=>{
   if(await hasPostgisGeom(tx)){
    return tx.query<GeoFeature>(
     "SELECT * FROM farm_geo_features WHERE farm_id=$1 AND feature_type IN ('farm_boundary','zone_boundary') AND geom IS NOT NULL AND ST_Contains(geom,ST_SetSRID(ST_MakePoint($2,$3),4326)) ORDER BY created_at DESC,id",
     [farmId,lon,lat]);
   }
   const rows=await tx.query<GeoFeature>("SELECT * FROM farm_geo_features WHERE farm_id=$1 AND feature_type IN ('farm_boundary','zone_boundary') ORDER BY created_at DESC,id",[farmId]);
   return rows.filter(r=>r.geometry.type==='Polygon'&&pointInPolygon([lon,lat],r.geometry.coordinates[0]));
  });
 }

 // Non-boundary infrastructure features nearest a point (access points, water sources, feed
 // storage, hazards, routes -- never boundary polygons, which "nearest" doesn't meaningfully rank).
 // PostGIS's geography cast gives a real metre distance; the JS fallback uses haversine, which is
 // the same great-circle approximation, not a plane distance -- both are labelled distanceM, never
 // confused with the separate local pen-coordinate metre system.
 async nearestFeatures(farmId:string,point:Position,limit=10):Promise<(GeoFeature&{distanceM:number})[]>{
  z.uuid().parse(farmId);
  const [lon,lat]=z.tuple([z.number().finite().min(-180).max(180),z.number().finite().min(-90).max(90)]).parse(point);
  const n=z.number().int().min(1).max(100).parse(limit);
  return this.scoped(null,async tx=>{
   if(await hasPostgisGeom(tx)){
    return tx.query<GeoFeature&{distanceM:number}>(
     "SELECT *,ST_Distance(geom::geography,ST_SetSRID(ST_MakePoint($2,$3),4326)::geography) AS \"distanceM\" FROM farm_geo_features WHERE farm_id=$1 AND feature_type NOT IN ('farm_boundary','zone_boundary') AND geom IS NOT NULL ORDER BY geom::geography<->ST_SetSRID(ST_MakePoint($2,$3),4326)::geography LIMIT $4",
     [farmId,lon,lat,n]);
   }
   const rows=await tx.query<GeoFeature>("SELECT * FROM farm_geo_features WHERE farm_id=$1 AND feature_type NOT IN ('farm_boundary','zone_boundary') ORDER BY created_at DESC,id",[farmId]);
   return rows.map(r=>({...r,distanceM:haversineM([lon,lat],ring(r.geometry)[0])})).sort((a,b)=>a.distanceM-b.distanceM).slice(0,n);
  });
 }

 // Simple aggregate, identical on every driver -- no spatial machinery needed for a GROUP BY.
 async countByType(farmId:string):Promise<Record<string,number>>{
  z.uuid().parse(farmId);
  const rows=await this.scoped(null,tx=>tx.query<{feature_type:string;count:string}>('SELECT feature_type,count(*)::text FROM farm_geo_features WHERE farm_id=$1 GROUP BY feature_type',[farmId]));
  return Object.fromEntries(rows.map(r=>[r.feature_type,Number(r.count)]));
 }
}
