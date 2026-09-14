import { z } from 'zod';
import { scopeSchema } from './tasks';
const position=z.tuple([z.number().finite().min(-180).max(180),z.number().finite().min(-90).max(90)]);
export const geometrySchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('Point'),coordinates:position}).strict(),
 z.object({type:z.literal('LineString'),coordinates:z.array(position).min(2).max(500)}).strict(),
 z.object({type:z.literal('Polygon'),coordinates:z.array(z.array(position).min(4).max(500)).length(1)}).strict(),
]).superRefine((g,ctx)=>{
 const points=g.type==='Point'?[g.coordinates]:g.type==='Polygon'?g.coordinates[0]:g.coordinates;
 if(Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0]))>180)ctx.addIssue({code:'custom',message:'Antimeridian geometry requires a future projection adapter'});
 if(g.type==='Polygon'){
  const first=points[0],last=points[points.length-1];
  if(first[0]!==last[0]||first[1]!==last[1])ctx.addIssue({code:'custom',message:'Close the polygon ring'});
  const area=points.slice(1).reduce((sum,p,i)=>sum+points[i][0]*p[1]-p[0]*points[i][1],0);
  if(Math.abs(area)<1e-12)ctx.addIssue({code:'custom',message:'Polygon must enclose a nonzero area'});
  const cross=(a:number[],b:number[],c:number[])=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  for(let i=0;i<points.length-1;i++)for(let j=i+2;j<points.length-1;j++){
   if(i===0&&j===points.length-2)continue;
   const a=points[i],b=points[i+1],c=points[j],d=points[j+1];
   if(Math.max(Math.min(a[0],b[0]),Math.min(c[0],d[0]))<=Math.min(Math.max(a[0],b[0]),Math.max(c[0],d[0])) && Math.max(Math.min(a[1],b[1]),Math.min(c[1],d[1]))<=Math.min(Math.max(a[1],b[1]),Math.max(c[1],d[1])) && cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0){ctx.addIssue({code:'custom',message:'Polygon edges must not intersect'});return;}
  }
 }
});
export type Geometry=z.infer<typeof geometrySchema>;
export const featureTypes=['farm_location','farm_boundary','zone_boundary','pen_footprint','access_point','water_source','feed_storage','hazard','route'] as const;
export const geoFeatureSchema=scopeSchema.extend({id:z.uuid(),name:z.string().trim().min(1).max(120),featureType:z.enum(featureTypes),geometry:geometrySchema,srid:z.literal(4326),source:z.string().trim().min(1).max(500),acquiredAt:z.iso.datetime().refine(v=>Date.parse(v)<=Date.now()),captureMethod:z.string().trim().min(1).max(120),accuracyM:z.number().finite().positive().nullable()}).strict().refine(v=>!v.penId||!!v.zoneId,'Pen requires zone');
