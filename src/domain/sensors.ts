import { z } from "zod";
import { scopeSchema } from "./tasks";
const finite=z.number().finite();const short=z.string().trim().min(1).max(120);
export const deviceSchema=scopeSchema.extend({id:z.uuid(),name:short,externalDeviceId:short,deviceType:z.string().trim().min(1).max(80),manufacturer:z.string().trim().max(120).nullable(),model:z.string().trim().max(120).nullable(),installedAt:z.iso.datetime().refine(v=>Date.parse(v)<=Date.now()).nullable(),staleAfterMinutes:z.number().int().min(1).max(10080),offlineAfterMinutes:z.number().int().max(43200)}).strict().refine(v=>!v.penId||!!v.zoneId,'Pen requires zone').refine(v=>v.offlineAfterMinutes>v.staleAfterMinutes,'Offline interval must exceed stale interval');
export const channelSchema=z.object({sensorId:z.uuid(),metric:z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),unit:z.string().trim().min(1).max(40),warningLow:finite.nullable(),warningHigh:finite.nullable(),criticalLow:finite.nullable(),criticalHigh:finite.nullable()}).strict().superRefine((v,c)=>{
 const pairs:[number|null,number|null,boolean][]=[[v.warningLow,v.warningHigh,false],[v.criticalLow,v.criticalHigh,false],[v.criticalLow,v.warningLow,true],[v.warningHigh,v.criticalHigh,true],[v.criticalLow,v.warningHigh,false],[v.warningLow,v.criticalHigh,false]];
 if(pairs.some(([low,high,equal])=>low!==null&&high!==null&&(equal?low>high:low>=high)))c.addIssue({code:'custom',message:'Critical limits must enclose warning limits; lower must be below upper'});
});
export const readingSchema=z.object({id:z.uuid(),sensorId:z.uuid(),metric:z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),value:finite,unit:z.string().trim().min(1).max(40),observedAt:z.iso.datetime().refine(v=>Date.parse(v)<=Date.now(),'Reading cannot be in the future'),quality:z.enum(['valid','suspect','invalid']),source:short}).strict();
export const ingestionSchema=z.array(readingSchema).min(1).max(200);
export const layoutSchema=z.object({penId:z.uuid(),lengthM:finite.positive().max(10000),widthM:finite.positive().max(10000),heightM:finite.positive().max(100).nullable(),gridIntervalM:finite.positive().max(1000),originDescription:z.string().trim().min(1).max(200),orientationDegrees:finite.min(0).lt(360),referenceLabel:short}).strict().refine(v=>v.lengthM/v.gridIntervalM<=100 && v.widthM/v.gridIntervalM<=100,'Choose a grid with at most 100 lines on each axis');
export const placementSchema=z.object({id:z.uuid(),sensorId:z.uuid(),penId:z.uuid(),localX:finite.min(0),localY:finite.min(0),localZ:finite.min(0).nullable(),locationLabel:short,landmarkDescription:z.string().trim().min(1).max(1000),referenceCaptureId:z.uuid().nullable()}).strict();
export type Health='healthy'|'warning'|'critical'|'stale'|'offline'|'unknown';
export type ChannelLimits={warning_low:number|null;warning_high:number|null;critical_low:number|null;critical_high:number|null};
export function readingHealth(r:{value:number;quality:string;observed_at:Date|string}|null,c:ChannelLimits,staleMinutes:number,offlineMinutes:number,now=Date.now()):Health {
 if(!r)return 'unknown';const age=(now-new Date(r.observed_at).getTime())/60000;
 if(!Number.isFinite(age)||age<0)return 'unknown';if(age>=offlineMinutes)return 'offline';if(age>=staleMinutes)return 'stale';
 if(r.quality!=='valid'||!Number.isFinite(r.value))return 'unknown';
 if((c.critical_low!==null&&r.value<=c.critical_low)||(c.critical_high!==null&&r.value>=c.critical_high))return 'critical';
 if((c.warning_low!==null&&r.value<=c.warning_low)||(c.warning_high!==null&&r.value>=c.warning_high))return 'warning';
 if(Object.values(c).every(v=>v===null))return 'unknown';return 'healthy';
}
export function deviceHealth(statuses:Health[],lifecycle:string):Health {
 if(lifecycle!=='installed')return 'offline';if(!statuses.length)return 'unknown';
 // One device state; fresh critical conditions take priority, then missing/stale coverage.
 return (['critical','offline','stale','warning','unknown','healthy'] as Health[]).find(s=>statuses.includes(s))??'unknown';
}
