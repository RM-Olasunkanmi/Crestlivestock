import { z } from "zod";
export const automatedObservationSchema=z.object({
 id:z.uuid(),penId:z.uuid(),sensorId:z.uuid().nullable().default(null),species:z.string().trim().min(1).max(80),
 observationType:z.enum(["estimated_count","activity_estimate","unusual_inactivity","possible_mortality","crowding","unusual_movement","welfare_concern"]),
 observedAt:z.iso.datetime({offset:true}).refine(d=>Date.parse(d)<=Date.now(),"Observation cannot be future dated"),
 value:z.number().finite().nonnegative().nullable().default(null),confidence:z.number().min(0).max(1),
 localPosition:z.object({x:z.number().finite().nonnegative(),y:z.number().finite().nonnegative(),z:z.number().finite().nonnegative().optional(),accuracyM:z.number().finite().positive(),label:z.string().trim().min(1).max(200),method:z.literal("external_approximation"),calibrationReference:z.string().trim().min(1).max(200).optional()}).strict().nullable().default(null),
 captureId:z.uuid().nullable().default(null),modelVersion:z.string().trim().min(1).max(120),
 source:z.enum(["crest_sensor","camera_vision","api","import"]),externalEventId:z.string().trim().min(1).max(200),
}).strict().refine(v=>v.observationType!=="estimated_count"||(v.value!==null&&Number.isSafeInteger(v.value)),"Estimated count must be a nonnegative whole number");
export const reviewObservationSchema=z.object({id:z.uuid(),observationId:z.uuid(),status:z.enum(["acknowledged","verified","rejected","resolved"]),note:z.string().trim().min(1).max(2000)}).strict();
export const confirmObservationMortalitySchema=z.object({observationId:z.uuid(),eventId:z.uuid(),quantity:z.number().int().positive().max(2147483647),note:z.string().trim().min(1).max(2000),confirmedByInspection:z.literal(true)}).strict();
export type BehaviourRuleProfile={speciesKey:string;version:string;lifeStage?:string;productionType?:string;timeWindow?:{startHour:number;endHour:number};environmentConditions?:Record<string,{min?:number;max?:number}>;thresholds:Record<string,number>;validation:"NOT_VALIDATED"|"RESEARCH_VALIDATED";validationReference?:string;output:"welfare_concern"|"unusual_inactivity";requiresHumanInspection:true};
// No inference engine or calibrated camera projection is implemented.
export type CameraCalibrationContract={cameraId:string;penId:string;version:string;imageWidth:number;imageHeight:number;controlPoints:{imageX:number;imageY:number;localX:number;localY:number}[];validatedBy:string;residualErrorM:number;validFrom:string};
