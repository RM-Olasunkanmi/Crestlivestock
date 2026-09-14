"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { database } from "../server/database";
import { resolveContext } from "../server/context";
import { AnimalService } from "../server/animals";
import { TaskService } from "../server/tasks";
import { AnimalIntelligenceService } from "../server/animal-intelligence";
import { AuthorizationError,DomainError } from "../server/livestock";
import { logActionFailure } from "../server/observability";
import type { ProductState } from "./product-form";
export async function animalAction(kind:string,state:ProductState,data:FormData):Promise<ProductState>{
 const v=Object.fromEntries([...data.entries()].filter((e):e is [string,string]=>typeof e[1]==="string"));
 const {membership:m,service}=await resolveContext();let destination="/";
 try {
  const s=new AnimalService(database(),m.organizationId,m.userId);
  if(kind==="field") {const d=await service.pen(v.penId);await new TaskService(database(),m.organizationId,m.userId).observe({id:v.id,farmId:d.farm.id,zoneId:d.zone.id,penId:d.pen.id,taskId:null,category:v.category,severity:v.severity,note:v.note,observedAt:v.observedAt.endsWith("Z")?v.observedAt:`${v.observedAt}Z`});destination=`/pens/${v.penId}/observations`;}
  else if(kind==="group"){await s.group({id:v.id,penId:v.penId,name:v.name,notes:v.notes});destination=`/pens/${v.penId}/animals`;}
  else if(kind==="register"){const a=await s.register({id:v.id,penId:v.penId,groupId:v.groupId||null,tag:v.tag,name:v.name,sex:v.sex,breed:v.breed,dateOfBirth:v.dateOfBirth||null,acquisitionSource:v.acquisitionSource,notes:v.notes});destination=`/animals/${a.id}`;}
  else if(kind==="event"){await s.record({id:v.id,animalId:v.animalId,eventType:v.eventType,value:v.value?Number(v.value):null,note:v.note,source:"Manual Crest Livestock",observedAt:v.observedAt.endsWith("Z")?v.observedAt:`${v.observedAt}Z`});destination=`/animals/${v.animalId}`;}
  else {
   const intelligence=new AnimalIntelligenceService(database(),m.organizationId,m.userId);
   if(kind==="review")await intelligence.review({id:v.id,observationId:v.observationId,status:v.status,note:v.note});
   else if(kind==="mortality")await intelligence.confirmMortality({observationId:v.observationId,eventId:v.eventId,quantity:Number(v.quantity),note:v.note,confirmedByInspection:v.confirmedByInspection==="true"});
   else throw new DomainError("Unknown animal action");
   destination="/monitoring/observations";
  }
 } catch(e){return {error:e instanceof ZodError?e.issues.map(i=>i.message).join("; "):e instanceof DomainError||e instanceof AuthorizationError?e.message:`Unable to save (ref: ${logActionFailure("animal",e)})`,values:v,attempt:state.attempt+1};}
 revalidatePath("/","layout");redirect(destination);
}
