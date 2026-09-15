"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { resolveContext } from "../server/context";
import { database } from "../server/database";
import { CycleService } from "../server/cycles";
import { EconomicsService } from "../server/economics";
import { SensorService } from "../server/sensors";
import { TaskService } from "../server/tasks";
import { GeographyService } from "../server/geography";
import { AuthorizationError,DomainError } from "../server/livestock";
import type { ProductState } from "./product-form";
function submitted(data:FormData) {return Object.fromEntries([...data.entries()].filter(([k,v])=>!k.startsWith('$ACTION_') && typeof v==='string')) as Record<string,string>;}
function failure(error:unknown,values:Record<string,string>,state:ProductState):ProductState {
  if(typeof error==='object' && error && 'digest' in error && String(error.digest).startsWith('NEXT_REDIRECT')) throw error;
  let message="Unable to save this record. Your input is retained.";
  if(error instanceof ZodError) message=error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join('; ');
  else if(error instanceof DomainError || error instanceof AuthorizationError) message=error.message;
  else if(typeof error==='object' && error && 'code' in error) {
    if(error.code==='23505') message="This reference already exists. Open the existing record or use a unique code.";
    if(error.code==='23503' || error.code==='42501') message="The selected reference is not available in this organization.";
    if(error.code==='23514') message="Record rejected by integrity rules. Check scope, lifecycle, evidence, units and dates. An active cycle cannot overlap another cycle.";
  }
  return {error:message,values,attempt:state.attempt+1};
}
const time=(v:string)=>v.endsWith('Z')?v:`${v}Z`;
export async function recordGeographyAction(state:ProductState,data:FormData):Promise<ProductState>{
 const v=submitted(data);
 try{if(!v.geometry||v.geometry.length>100000)throw new DomainError('Add a valid mapped boundary under 100 KB.');let geometry:unknown;try{geometry=JSON.parse(v.geometry);}catch{throw new DomainError('The mapped boundary could not be read. Please check the data and try again.');}
 const {membership:m}=await resolveContext();await new GeographyService(database(),m.organizationId,m.userId).record({id:v.id,farmId:v.farmId,zoneId:v.zoneId||null,penId:v.penId||null,name:v.name,featureType:v.featureType,geometry,srid:4326,source:v.source,acquiredAt:time(v.acquiredAt),captureMethod:v.captureMethod,accuracyM:v.accuracyM?Number(v.accuracyM):null});
 }catch(error){return failure(error,v,state);}revalidatePath('/', 'layout');redirect(`/farms/${v.farmId}/map`);
}
export async function sensorAction(kind:string,state:ProductState,data:FormData):Promise<ProductState> {
 const v=submitted(data);let destination='/environment';const n=(key:string)=>v[key]?.trim()?Number(v[key]):NaN;const optional=(key:string)=>v[key]?.trim()?Number(v[key]):null;
 try {const {membership:m}=await resolveContext();const s=new SensorService(database(),m.organizationId,m.userId);
   if(kind==='register'){const d=await s.register({id:v.id,farmId:v.farmId,zoneId:v.zoneId||null,penId:v.penId||null,name:v.name,externalDeviceId:v.externalDeviceId,deviceType:v.deviceType,manufacturer:v.manufacturer||null,model:v.model||null,installedAt:null,staleAfterMinutes:n('staleAfterMinutes'),offlineAfterMinutes:n('offlineAfterMinutes')});destination=`/environment/${d.id}`;}
   else if(kind==='channel'){await s.channel({sensorId:v.sensorId,metric:v.metric,unit:v.unit,warningLow:optional('warningLow'),warningHigh:optional('warningHigh'),criticalLow:optional('criticalLow'),criticalHigh:optional('criticalHigh')});destination=`/environment/${v.sensorId}`;}
   else if(kind==='reading'){await s.ingest([{id:v.id,sensorId:v.sensorId,metric:v.metric,value:n('value'),unit:v.unit,observedAt:time(v.observedAt),quality:v.quality,source:v.source}]);destination=`/environment/${v.sensorId}`;}
   else if(kind==='layout'){await s.layout({penId:v.penId,lengthM:n('lengthM'),widthM:n('widthM'),heightM:optional('heightM'),gridIntervalM:n('gridIntervalM'),originDescription:v.originDescription,orientationDegrees:n('orientationDegrees'),referenceLabel:v.referenceLabel});destination=`/pens/${v.penId}/location`;}
   else if(kind==='place'){await s.place({id:v.id,sensorId:v.sensorId,penId:v.penId,localX:n('localX'),localY:n('localY'),localZ:optional('localZ'),locationLabel:v.locationLabel,landmarkDescription:v.landmarkDescription,referenceCaptureId:v.referenceCaptureId||null});destination=`/pens/${v.penId}/location?sensor=${v.sensorId}`;}
   else if(kind==='task'){const {device:d}=await s.detail(v.sensorId);const t=await new TaskService(database(),m.organizationId,m.userId).create({id:v.id,farmId:d.farm_id,zoneId:d.zone_id,penId:d.pen_id,sensorId:d.id,title:v.title,instructions:v.instructions,taskType:'sensor_check',priority:v.priority,dueAt:null,assignedToUserId:null});destination=`/tasks/${t.id}`;}
   else throw new DomainError('Unknown sensor operation');
 }catch(error){return failure(error,v,state);}
 revalidatePath('/', 'layout');redirect(destination);
}
export async function recordEconomicsAction(state:ProductState,data:FormData):Promise<ProductState> {
  const v=submitted(data);
  try {const {membership:m}=await resolveContext();await new EconomicsService(database(),m.organizationId,m.userId).record({id:v.id,farmId:v.farmId,zoneId:v.zoneId||null,penId:v.penId||null,cycleId:v.cycleId||null,kind:v.kind,category:v.category,amount:v.amount,currency:v.currency,quantity:v.quantity||null,unit:v.unit||null,description:v.description,occurredAt:time(v.occurredAt)});}
  catch(error){return failure(error,v,state);}
  // Land back on the farm-scoped Money view for the farm the entry was recorded against, rather
  // than dropping the operator into the org-wide ledger they may not have been looking at.
  revalidatePath('/', 'layout');redirect(`/economics?farm=${v.farmId}`);
}
export async function reverseEconomicsAction(state:ProductState,data:FormData):Promise<ProductState> {
  const v=submitted(data);let farmId:string;
  try {const {membership:m}=await resolveContext();const reversal=await new EconomicsService(database(),m.organizationId,m.userId).reverse({id:v.id,recordId:v.recordId,reason:v.reason});farmId=reversal.farm_id;}
  catch(error){return failure(error,v,state);}
  revalidatePath('/', 'layout');redirect(`/economics?farm=${farmId}`);
}
export async function createCycleAction(state:ProductState,data:FormData):Promise<ProductState> {
  const v=submitted(data);let id:string;
  try {const {membership:m}=await resolveContext();const service=new CycleService(database(),m.organizationId,m.userId);
    id=(await service.create({id:v.id,farmId:v.farmId,zoneId:v.zoneId||null,penId:v.penId||null,name:v.name,code:v.code,species:v.species,productionType:v.productionType,startAt:time(v.startAt),plannedEndAt:v.plannedEndAt?time(v.plannedEndAt):null,notes:v.notes})).id;
  } catch(error){return failure(error,v,state);}
  revalidatePath('/', 'layout');redirect(`/cycles/${id}`); // cycle detail itself is not farm-scoped; the cycle carries its own farm_id
}
export async function transitionCycleAction(state:ProductState,data:FormData):Promise<ProductState> {
  const v=submitted(data);
  try {const {membership:m}=await resolveContext();await new CycleService(database(),m.organizationId,m.userId).transition({id:v.id,status:v.status,note:v.note??''});}
  catch(error){return failure(error,v,state);}
  revalidatePath('/', 'layout');redirect(`/cycles/${v.id}`);
}
