import { z } from "zod";
import { animalEventSchema,groupSchema,individualSchema } from "../domain/animals";
import { resolveSpeciesProfile } from "../domain/species";
import { OperationScope } from "./operation-scope";
import { DomainError } from "./livestock";
export type IndividualAnimal={id:string;pen_id:string;group_id:string|null;species:string;tag:string;name:string;sex:string;breed:string;date_of_birth:string|null;acquisition_source:string;notes:string};
export class AnimalService extends OperationScope {
 list(penId:string){z.uuid().parse(penId);return this.scoped(null,tx=>tx.query<IndividualAnimal>("SELECT * FROM individual_animals WHERE pen_id=$1 ORDER BY tag LIMIT 200",[penId]));}
 groups(penId:string){z.uuid().parse(penId);return this.scoped(null,tx=>tx.query<{id:string;name:string;species:string}>("SELECT id,name,species FROM livestock_groups WHERE pen_id=$1 ORDER BY name LIMIT 200",[penId]));}
 group(input:unknown){const v=groupSchema.parse(input);return this.scoped("hierarchy.write",async tx=>{
  const [p]=await tx.query<{species:string}>("SELECT species FROM pens WHERE id=$1",[v.penId]);if(!p)throw new DomainError("Area not found");
  return tx.query("INSERT INTO livestock_groups(id,organization_id,pen_id,name,species,notes,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7)",[v.id,this.organizationId,v.penId,v.name,p.species,v.notes,this.userId]);
 });}
 register(input:unknown){const v=individualSchema.parse(input);return this.scoped("evidence.write",async tx=>{
  const [p]=await tx.query<{species:string}>("SELECT species FROM pens WHERE id=$1",[v.penId]);if(!p)throw new DomainError("Area not found");
  if(!resolveSpeciesProfile(p.species).supportsIndividualTracking)throw new DomainError("Individual tracking is not configured for this profile");
  return (await tx.query<IndividualAnimal>("INSERT INTO individual_animals(id,organization_id,pen_id,group_id,species,tag,name,sex,breed,date_of_birth,acquisition_source,notes,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *",[v.id,this.organizationId,v.penId,v.groupId,p.species,v.tag,v.name,v.sex,v.breed,v.dateOfBirth,v.acquisitionSource,v.notes,this.userId]))[0];
 });}
 detail(id:string){z.uuid().parse(id);return this.scoped(null,async tx=>{
  const [animal]=await tx.query<IndividualAnimal>("SELECT * FROM individual_animals WHERE id=$1",[id]);if(!animal)throw new DomainError("Animal not found");
  const events=await tx.query<{id:string;event_type:string;value:number|null;note:string;source:string;observed_at:Date}>("SELECT * FROM individual_animal_events WHERE animal_id=$1 ORDER BY observed_at DESC,recorded_at DESC LIMIT 100",[id]);return {animal,events};
 });}
 record(input:unknown){const v=animalEventSchema.parse(input);return this.scoped("evidence.write",async tx=>{
  const [a]=await tx.query<IndividualAnimal>("SELECT * FROM individual_animals WHERE id=$1",[v.animalId]);if(!a)throw new DomainError("Animal not found");
  const profile=resolveSpeciesProfile(a.species);
  if(["vaccination","deworming"].includes(v.eventType)&&!profile.healthEvents.includes(v.eventType))throw new DomainError("Health event is not configured for this species");
  if(v.eventType==="breeding_status"&&!profile.productionEvents.includes("breeding"))throw new DomainError("Breeding is not configured for this species");
  return tx.query("INSERT INTO individual_animal_events(id,organization_id,animal_id,event_type,value,note,source,observed_at,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[v.id,this.organizationId,v.animalId,v.eventType,v.value,v.note,v.source,v.observedAt,this.userId]);
 });}
}
