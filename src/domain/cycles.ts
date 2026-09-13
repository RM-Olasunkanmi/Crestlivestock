import { z } from "zod";
import { scopeSchema } from "./tasks";
export const cycleStatuses = ["planned","active","completed","cancelled"] as const;
export type CycleStatus = typeof cycleStatuses[number];
export const cycleTransitions: Record<CycleStatus, readonly CycleStatus[]> = { planned:["active","cancelled"],active:["completed","cancelled"],completed:[],cancelled:[] };
export const cycleSchema = scopeSchema.extend({
  id:z.uuid(),name:z.string().trim().min(1).max(120),code:z.string().regex(/^[A-Z0-9_-]{1,32}$/),
  species:z.string().trim().min(1).max(80),productionType:z.string().trim().min(1).max(80),
  startAt:z.iso.datetime(),plannedEndAt:z.iso.datetime().nullable(),notes:z.string().trim().max(4000),
}).strict().refine(v=>!v.penId || !!v.zoneId,"A pen requires a zone")
  .refine(v=>!v.plannedEndAt || v.plannedEndAt>=v.startAt,"Planned end must follow start");
export const cycleTransitionSchema = z.object({id:z.uuid(),status:z.enum(["active","completed","cancelled"]),note:z.string().trim().max(2000)}).strict()
  .refine(v=>v.status==='active' || !!v.note,"Confirm the current ledger closing basis, or give a cancellation reason");
export type PopulationSnapshot = {basis:"ledger_snapshot";capturedAt:string;pens:{penId:string;population:number;version:string|number}[]};
export const snapshotPopulation = (s:PopulationSnapshot|null) => s ? s.pens.reduce((n,p)=>n+p.population,0) : null;
