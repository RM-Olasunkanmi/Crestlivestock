import { z } from "zod";
export const incomingEnvelopeSchema=z.object({version:z.literal(1),externalEventId:z.string().trim().min(1).max(200),eventType:z.enum(["field_observation","inspection","location","asset_observation","tracking_event"]),occurredAt:z.iso.datetime({offset:true}),farmExternalReference:z.string().trim().min(1).max(200),areaExternalReference:z.string().max(200).nullable().default(null),note:z.string().max(4000).default(""),location:z.object({longitude:z.number().finite().min(-180).max(180),latitude:z.number().finite().min(-90).max(90),accuracyM:z.number().finite().positive().optional()}).strict().nullable().default(null),attachments:z.array(z.object({externalReference:z.string().min(1).max(500),mediaType:z.enum(["image/jpeg","image/png","image/webp"])}).strict()).max(20).default([]),provenance:z.object({provider:z.enum(["survey123","crest_track","api","import"]),adapterVersion:z.string().max(80),externalRecordReference:z.string().max(200)}).strict()}).strict();
export type IncomingEnvelope=z.infer<typeof incomingEnvelopeSchema>;
export interface IntegrationAdapter { normalize(input:unknown):IncomingEnvelope }
// Survey123 contract fixture. Native webhook delivery must pass through an authenticated bridge;
// this adapter does not claim that ArcGIS emits Crest's HMAC headers.
export const survey123Adapter:IntegrationAdapter={normalize(input){
 const v=z.object({eventId:z.string(),occurredAt:z.string(),feature:z.object({attributes:z.object({globalid:z.string(),crest_farm_reference:z.string(),crest_area_reference:z.string().optional(),notes:z.string().optional()}),geometry:z.object({x:z.number(),y:z.number(),spatialReference:z.object({wkid:z.literal(4326)})}).optional()})}).parse(input);
 return incomingEnvelopeSchema.parse({version:1,externalEventId:v.eventId,eventType:"inspection",occurredAt:v.occurredAt,farmExternalReference:v.feature.attributes.crest_farm_reference,areaExternalReference:v.feature.attributes.crest_area_reference??null,note:v.feature.attributes.notes??"",location:v.feature.geometry?{longitude:v.feature.geometry.x,latitude:v.feature.geometry.y}:null,provenance:{provider:"survey123",adapterVersion:"survey123-contract-v1",externalRecordReference:v.feature.attributes.globalid}});
}};
export const crestTrackAdapter:IntegrationAdapter={normalize(input){const v=incomingEnvelopeSchema.parse(input);if(v.provenance.provider!=="crest_track")throw new Error("Crest Track provider required");return v;}};
export function normalizeIncoming(provider:string,input:unknown):IncomingEnvelope {
 if(provider==="survey123")return survey123Adapter.normalize(input);
 if(provider==="crest_track")return crestTrackAdapter.normalize(input);
 const v=incomingEnvelopeSchema.parse(input);if(v.provenance.provider!==provider)throw new Error("Provider mismatch");return v;
}
