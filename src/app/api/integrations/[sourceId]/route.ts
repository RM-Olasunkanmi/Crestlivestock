import { z } from "zod";
import { database } from "../../../../server/database";
import { IntegrationService,integrationSecretName,verifyIntegrationSignature } from "../../../../server/integrations";
import { normalizeIncoming } from "../../../../domain/integrations";
export const runtime="nodejs";
export async function POST(request:Request,{params}:{params:Promise<{sourceId:string}>}){
 const {sourceId}=await params;if(!z.uuid().safeParse(sourceId).success)return Response.json({error:"Unknown connection"},{status:404});
 const secret=process.env[integrationSecretName(sourceId)];if(!secret||secret.length<32)return Response.json({error:"Connection not configured"},{status:503});
 // Bound actual streamed bytes, not just the attacker-controlled Content-Length header.
 const reader=request.body?.getReader();if(!reader)return Response.json({error:"Body required"},{status:400});
 const chunks:Uint8Array[]=[];let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>262144){await reader.cancel();return Response.json({error:"Submission too large"},{status:413});}chunks.push(value);}}catch{return Response.json({error:"Incomplete submission"},{status:400});}
 const body=Buffer.concat(chunks).toString("utf8");
 if(!verifyIntegrationSignature(sourceId,body,request.headers.get("x-crest-timestamp")??"",request.headers.get("x-crest-signature")??"",secret))return Response.json({error:"Invalid signature"},{status:401});
 try{
  const db=database();const source=await db.transaction(async tx=>{await tx.query("SET LOCAL ROLE crest_app");return (await tx.query<{organization_id:string;provider:string;created_by_user_id:string}>("SELECT * FROM resolve_integration_route($1)",[sourceId]))[0];});
  if(!source)return Response.json({error:"Unknown connection"},{status:404});
  const envelope=normalizeIncoming(source.provider,JSON.parse(body));const id=await new IntegrationService(db,source.organization_id,source.created_by_user_id).accept(sourceId,envelope);
  return Response.json({id,status:"received_for_review",appliedToFarmEvidence:false},{status:202});
 }catch{return Response.json({error:"Submission could not be accepted; check mapping, provider contract and membership"},{status:422});}
}
