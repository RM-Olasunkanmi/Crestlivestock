import { z } from "zod";
import { automatedObservationSchema,confirmObservationMortalitySchema,reviewObservationSchema } from "../domain/animal-intelligence";
import { OperationScope } from "./operation-scope";
import { DomainError } from "./livestock";
export type AutomatedObservation={id:string;pen_id:string;sensor_id:string|null;species:string;observation_type:string;observed_at:Date;value:number|null;confidence:number;local_position:z.infer<typeof automatedObservationSchema>["localPosition"];capture_id:string|null;model_version:string;source:string;external_event_id:string;created_by_user_id:string;status:string;expected:string;pen_name:string};
export class AnimalIntelligenceService extends OperationScope {
 ingest(input:unknown){const v=automatedObservationSchema.parse(input);return this.scoped("sensor.ingest",async tx=>{
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,18))",[`${this.organizationId}:${v.source}:${v.externalEventId}`]);
  const [prior]=await tx.query<AutomatedObservation>("SELECT * FROM automated_animal_observations WHERE source=$1 AND external_event_id=$2",[v.source,v.externalEventId]);
  if(prior){
   const equivalent=automatedObservationSchema.parse({id:v.id,penId:prior.pen_id,sensorId:prior.sensor_id,species:prior.species,observationType:prior.observation_type,observedAt:new Date(prior.observed_at).toISOString(),value:prior.value,confidence:prior.confidence,localPosition:prior.local_position,captureId:prior.capture_id,modelVersion:prior.model_version,source:prior.source,externalEventId:prior.external_event_id});
   if(JSON.stringify(equivalent)!==JSON.stringify({...v,observedAt:new Date(v.observedAt).toISOString()}))throw new DomainError("External event reference reused with different evidence");
   return prior;
  }
  if(v.localPosition){const [layout]=await tx.query<{length_m:number;width_m:number;height_m:number|null}>("SELECT * FROM pen_layouts WHERE pen_id=$1",[v.penId]);if(!layout||v.localPosition.x>layout.length_m||v.localPosition.y>layout.width_m||(v.localPosition.z!==undefined&&layout.height_m!==null&&v.localPosition.z>layout.height_m))throw new DomainError("Approximate location must use a measured area layout");}
  return (await tx.query<AutomatedObservation>("INSERT INTO automated_animal_observations(id,organization_id,pen_id,sensor_id,species,observation_type,observed_at,value,confidence,local_position,capture_id,model_version,source,external_event_id,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *",[v.id,this.organizationId,v.penId,v.sensorId,v.species,v.observationType,v.observedAt,v.value,v.confidence,v.localPosition?JSON.stringify(v.localPosition):null,v.captureId,v.modelVersion,v.source,v.externalEventId,this.userId]))[0];
 });}
 // farmId optionally restricts observations to one farm (joined through the observation's pen ->
 // zone -> farm chain, since observations only carry pen_id directly) -- validated by the caller
 // against this organization before being passed in (see resolveFarmScope), never trusted as-is.
 list(penId:string|null=null,farmId:string|null=null){if(penId)z.uuid().parse(penId);if(farmId)z.uuid().parse(farmId);return this.scoped(null,tx=>tx.query<AutomatedObservation>(`SELECT o.*,p.name pen_name,
 COALESCE((SELECT r.status FROM animal_observation_reviews r WHERE r.observation_id=o.id ORDER BY r.sequence DESC LIMIT 1),'detected') status,
 (SELECT COALESCE(sum(quantity),0)::text FROM population_events e WHERE e.pen_id=o.pen_id) expected
 FROM automated_animal_observations o JOIN pens p ON p.id=o.pen_id JOIN zones z ON z.id=p.zone_id
 WHERE ($1::uuid IS NULL OR o.pen_id=$1) AND ($2::uuid IS NULL OR z.farm_id=$2) ORDER BY o.observed_at DESC,o.id LIMIT 100`,[penId,farmId]));}
 review(input:unknown){const v=reviewObservationSchema.parse(input);return this.scoped("observation.write",async tx=>{
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,17))",[v.observationId]);
  if(!(await tx.query("SELECT id FROM automated_animal_observations WHERE id=$1",[v.observationId])).length)throw new DomainError("Observation not found");
  const [prior]=await tx.query<{observation_id:string;status:string;note:string;created_by_user_id:string}>("SELECT * FROM animal_observation_reviews WHERE id=$1",[v.id]);
  if(prior){if(prior.observation_id!==v.observationId||prior.status!==v.status||prior.note!==v.note||prior.created_by_user_id!==this.userId)throw new DomainError("Review reference reused");return;}
  await tx.query("INSERT INTO animal_observation_reviews(id,organization_id,observation_id,status,note,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6)",[v.id,this.organizationId,v.observationId,v.status,v.note,this.userId]);
 });}
 confirmMortality(input:unknown){const v=confirmObservationMortalitySchema.parse(input);return this.scoped("cycle.manage",async tx=>{
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,17))",[v.observationId]);
  const [o]=await tx.query<AutomatedObservation>("SELECT * FROM automated_animal_observations WHERE id=$1",[v.observationId]);
  if(!o)throw new DomainError("Observation not found");
  if(!["possible_mortality","unusual_inactivity","welfare_concern"].includes(o.observation_type))throw new DomainError("Use a physical count to investigate count estimates");
  const [prior]=await tx.query<{event_id:string;quantity:number;note:string}>("SELECT l.event_id,e.quantity,e.note FROM animal_observation_mortality l JOIN population_events e ON e.id=l.event_id WHERE l.observation_id=$1",[v.observationId]);
  if(prior){if(prior.event_id!==v.eventId||prior.quantity!==-v.quantity||prior.note!==v.note)throw new DomainError("Mortality already recorded for this observation");return prior.event_id;}
  const [review]=await tx.query<{status:string}>("SELECT status FROM animal_observation_reviews WHERE observation_id=$1 ORDER BY sequence DESC LIMIT 1",[o.id]);
  if(review?.status!=="verified")throw new DomainError("A worker must verify the observation after inspection first");
  await tx.query("INSERT INTO population_events(id,organization_id,pen_id,event_type,quantity,occurred_at,source,note,created_by_user_id) VALUES($1,$2,$3,'mortality',$4,clock_timestamp(),$5,$6,$7)",[v.eventId,this.organizationId,o.pen_id,-v.quantity,`Human-verified observation ${o.id}`,v.note,this.userId]);
  await tx.query("INSERT INTO animal_observation_mortality(organization_id,pen_id,observation_id,event_id,created_by_user_id) VALUES($1,$2,$3,$4,$5)",[this.organizationId,o.pen_id,o.id,v.eventId,this.userId]);
  await tx.query("INSERT INTO animal_observation_reviews(id,organization_id,observation_id,status,note,created_by_user_id) VALUES(gen_random_uuid(),$1,$2,'resolved',$3,$4)",[this.organizationId,o.id,`Confirmed ${v.quantity} mortality; ledger event ${v.eventId}`,this.userId]);
  return v.eventId;
 });}
}
