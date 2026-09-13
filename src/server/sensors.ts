import { z } from "zod";
import { channelSchema,deviceSchema,ingestionSchema,layoutSchema,placementSchema,readingHealth,deviceHealth,type ChannelLimits } from "../domain/sensors";
import { OperationScope } from "./operation-scope";
import { DomainError } from "./livestock";
export type Device={id:string;farm_id:string;zone_id:string|null;pen_id:string|null;name:string;external_device_id:string;device_type:string;lifecycle_status:string;last_seen_at:Date|null;stale_after_minutes:number;offline_after_minutes:number};
export type Reading={id:string;sensor_id:string;metric:string;value:number;unit:string;quality:string;source:string;observed_at:Date;received_at:Date;created_by_user_id:string};
export type Channel=ChannelLimits & {sensor_id:string;metric:string;unit:string};
export type Layout={pen_id:string;length_m:number;width_m:number;height_m:number|null;grid_interval_m:number;origin_description:string;orientation_degrees:number;reference_label:string};
export type Placement={id:string;sensor_id:string;pen_id:string;local_x:number;local_y:number;local_z:number|null;location_label:string;landmark_description:string;created_at:Date};
export class SensorService extends OperationScope {
 async register(input:unknown){const v=deviceSchema.parse(input);return this.scoped('sensor.manage',async tx=>{await this.scope(tx,v);return (await tx.query<Device>('INSERT INTO sensor_devices(id,organization_id,farm_id,zone_id,pen_id,name,external_device_id,device_type,manufacturer,model,installed_at,stale_after_minutes,offline_after_minutes,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *',[v.id,this.organizationId,v.farmId,v.zoneId,v.penId,v.name,v.externalDeviceId,v.deviceType,v.manufacturer,v.model,v.installedAt,v.staleAfterMinutes,v.offlineAfterMinutes,this.userId]))[0];});}
 async channel(input:unknown){const v=channelSchema.parse(input);return this.scoped('sensor.manage',tx=>tx.query('INSERT INTO sensor_channels(organization_id,sensor_id,metric,unit,warning_low,warning_high,critical_low,critical_high,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[this.organizationId,v.sensorId,v.metric,v.unit,v.warningLow,v.warningHigh,v.criticalLow,v.criticalHigh,this.userId]));}
 // Transport independent, bounded, atomic ingestion. An authenticated adapter supplies the actor.
 async ingest(input:unknown){const readings=ingestionSchema.parse(input);return this.scoped('sensor.ingest',async tx=>{
   const result:Reading[]=[];
   for(const v of [...readings].sort((a,b)=>a.sensorId.localeCompare(b.sensorId)||a.id.localeCompare(b.id))){
     const [device]=await tx.query<Device>("SELECT * FROM sensor_devices WHERE id=$1 FOR UPDATE",[v.sensorId]);if(!device)throw new DomainError('Sensor not found in this organization');
     const [prior]=await tx.query<Reading>('SELECT * FROM sensor_readings WHERE id=$1',[v.id]);
     if(prior){if(prior.sensor_id!==v.sensorId||prior.metric!==v.metric||prior.value!==v.value||prior.unit!==v.unit||prior.quality!==v.quality||prior.source!==v.source||prior.created_by_user_id!==this.userId||new Date(prior.observed_at).toISOString()!==v.observedAt)throw new DomainError('Reading request ID already used for different evidence');result.push(prior);continue;}
     const [r]=await tx.query<Reading>('INSERT INTO sensor_readings(id,organization_id,sensor_id,metric,value,unit,observed_at,quality,source,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',[v.id,this.organizationId,v.sensorId,v.metric,v.value,v.unit,v.observedAt,v.quality,v.source,this.userId]);result.push(r);
   }return result;
 });}
 async layout(input:unknown){const v=layoutSchema.parse(input);return this.scoped('spatial.manage',tx=>tx.query('INSERT INTO pen_layouts(pen_id,organization_id,length_m,width_m,height_m,grid_interval_m,origin_description,orientation_degrees,reference_label,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[v.penId,this.organizationId,v.lengthM,v.widthM,v.heightM,v.gridIntervalM,v.originDescription,v.orientationDegrees,v.referenceLabel,this.userId]));}
 async place(input:unknown){const v=placementSchema.parse(input);return this.scoped('spatial.manage',tx=>tx.query('INSERT INTO sensor_placements(id,organization_id,sensor_id,pen_id,local_x,local_y,local_z,location_label,landmark_description,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[v.id,this.organizationId,v.sensorId,v.penId,v.localX,v.localY,v.localZ,v.locationLabel,v.landmarkDescription,this.userId]));}
 async overview(penId:string|null=null){if(penId)z.uuid().parse(penId);return this.scoped(null,async tx=>{
   const devices=await tx.query<Device>('SELECT * FROM sensor_devices WHERE ($1::uuid IS NULL OR pen_id=$1) ORDER BY name,id LIMIT 200',[penId]);const ids=devices.map(d=>d.id);
   const channels=await tx.query<Channel>('SELECT * FROM sensor_channels WHERE sensor_id=ANY($1::uuid[]) ORDER BY metric',[ids]);
   const readings=await tx.query<Reading>(`SELECT r.* FROM sensor_channels c JOIN LATERAL (SELECT * FROM sensor_readings r WHERE r.organization_id=c.organization_id AND r.sensor_id=c.sensor_id AND r.metric=c.metric ORDER BY observed_at DESC,received_at DESC,id DESC LIMIT 1) r ON true WHERE c.sensor_id=ANY($1::uuid[])`,[ids]);
   const placements=await tx.query<Placement>('SELECT DISTINCT ON(sensor_id) * FROM sensor_placements WHERE sensor_id=ANY($1::uuid[]) ORDER BY sensor_id,created_at DESC,id DESC',[ids]);
   return devices.map(d=>{const metrics=channels.filter(c=>c.sensor_id===d.id).map(c=>{const reading=readings.find(r=>r.sensor_id===d.id&&r.metric===c.metric)??null;return {...c,reading,health:readingHealth(reading,{warning_low:c.warning_low,warning_high:c.warning_high,critical_low:c.critical_low,critical_high:c.critical_high},d.stale_after_minutes,d.offline_after_minutes)};});return {...d,metrics,health:deviceHealth(metrics.map(c=>c.health),d.lifecycle_status),placement:placements.find(p=>p.sensor_id===d.id)??null};});
 });}
 async detail(id:string){z.uuid().parse(id);return this.scoped(null,async tx=>{const [device]=await tx.query<Device>('SELECT * FROM sensor_devices WHERE id=$1',[id]);if(!device)throw new DomainError('Sensor not found in this organization');return {device,channels:await tx.query<Channel>('SELECT * FROM sensor_channels WHERE sensor_id=$1 ORDER BY metric',[id]),history:await tx.query<Reading>("SELECT * FROM sensor_readings WHERE sensor_id=$1 ORDER BY received_at DESC,id DESC LIMIT 100",[id])};});}
 async penLayout(penId:string){z.uuid().parse(penId);return this.scoped(null,async tx=>{if(!(await tx.query('SELECT id FROM pens WHERE id=$1',[penId])).length)throw new DomainError('Pen not found in this organization');return (await tx.query<Layout>('SELECT * FROM pen_layouts WHERE pen_id=$1',[penId]))[0]??null;});}
}
