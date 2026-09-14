import { createHash,createHmac,timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { incomingEnvelopeSchema } from "../domain/integrations";
import { OperationScope } from "./operation-scope";
import { DomainError } from "./livestock";
export const integrationSecretName=(id:string)=>`CREST_INTEGRATION_SECRET_${z.uuid().parse(id).replaceAll("-","_")}`;
export function verifyIntegrationSignature(sourceId:string,body:string,timestamp:string,signature:string,secret:string,now=Date.now()){
 if(secret.length<32||!/^\d{10,13}$/.test(timestamp)||Math.abs(now-Number(timestamp))>300000||!/^sha256=[a-f0-9]{64}$/.test(signature))return false;
 const expected=createHmac("sha256",secret).update(`${sourceId}.${timestamp}.${body}`).digest();return timingSafeEqual(expected,Buffer.from(signature.slice(7),"hex"));
}
export class IntegrationService extends OperationScope {
 register(input:unknown){const v=z.object({id:z.uuid(),provider:z.enum(["survey123","crest_track","api","import"]),connectionName:z.string().trim().min(1).max(120),externalIdentifier:z.string().trim().min(1).max(200)}).strict().parse(input);return this.scoped("membership.manage",async tx=>(await tx.query<{id:string}>("INSERT INTO integration_sources(id,organization_id,provider,connection_name,external_identifier,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",[v.id,this.organizationId,v.provider,v.connectionName,v.externalIdentifier,this.userId]))[0]);}
 mapFarm(input:unknown){const v=z.object({sourceId:z.uuid(),externalFarmReference:z.string().trim().min(1).max(200),farmId:z.uuid()}).strict().parse(input);return this.scoped("membership.manage",tx=>tx.query("INSERT INTO integration_farm_mappings(organization_id,source_id,external_farm_reference,farm_id,created_by_user_id) VALUES($1,$2,$3,$4,$5)",[this.organizationId,v.sourceId,v.externalFarmReference,v.farmId,this.userId]));}
 list(){return this.scoped("membership.manage",tx=>tx.query<{id:string;provider:string;connection_name:string;enabled:boolean;last_received:Date|null}>("SELECT s.id,s.provider,s.connection_name,s.enabled,(SELECT max(received_at) FROM integration_inbox i WHERE i.source_id=s.id) last_received FROM integration_sources s ORDER BY s.created_at DESC LIMIT 100"));}
 accept(sourceId:string,input:unknown){z.uuid().parse(sourceId);const v=incomingEnvelopeSchema.parse(input);const encoded=JSON.stringify(v);if(Buffer.byteLength(encoded)>262144)throw new DomainError("Submission too large");const hash=createHash("sha256").update(encoded).digest("hex");return this.scoped("sensor.ingest",async tx=>{
  const [s]=await tx.query<{provider:string}>("SELECT provider FROM integration_sources WHERE id=$1 AND enabled FOR SHARE",[sourceId]);if(!s||s.provider!==v.provenance.provider)throw new DomainError("Integration unavailable or provider mismatch");
  const [mapping]=await tx.query<{farm_id:string}>("SELECT farm_id FROM integration_farm_mappings WHERE source_id=$1 AND external_farm_reference=$2",[sourceId,v.farmExternalReference]);if(!mapping)throw new DomainError("Map this external farm before accepting submissions");
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,19))",[`${sourceId}:${v.externalEventId}`]);
  const [prior]=await tx.query<{id:string;payload_hash:string}>("SELECT id,payload_hash FROM integration_inbox WHERE source_id=$1 AND external_event_id=$2",[sourceId,v.externalEventId]);if(prior){if(prior.payload_hash!==hash)throw new DomainError("External event ID reused with different evidence");return prior.id;}
  return (await tx.query<{id:string}>("INSERT INTO integration_inbox(organization_id,source_id,farm_id,external_event_id,event_type,occurred_at,envelope,payload_hash,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id",[this.organizationId,sourceId,mapping.farm_id,v.externalEventId,v.eventType,v.occurredAt,encoded,hash,this.userId]))[0].id;
 });}
}
