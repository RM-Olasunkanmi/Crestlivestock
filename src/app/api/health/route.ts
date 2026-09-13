import { database } from '../../../server/database';
export const dynamic='force-dynamic';
export async function GET(){
 try{await database().transaction(async tx=>{await tx.query('SET LOCAL ROLE crest_app');await tx.query('SELECT id FROM organizations LIMIT 0');});return Response.json({status:'ok'},{headers:{'Cache-Control':'no-store'}});}
 catch{return Response.json({status:'unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
