"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { resolveContext } from "../server/context";
import { database } from "../server/database";
import { MarketplaceService } from "../server/marketplace";
import { AuthorizationError,DomainError } from "../server/livestock";
import { logActionFailure } from "../server/observability";
import type { ProductState } from "./product-form";
export async function marketplaceAction(kind:string,state:ProductState,data:FormData):Promise<ProductState>{
 const v=Object.fromEntries([...data.entries()].filter((e):e is [string,string]=>typeof e[1]==="string"));const {membership:m}=await resolveContext();
 try {const s=new MarketplaceService(database(),m.organizationId,m.userId);
  if(kind==="create")await s.create({id:v.id,penId:v.penId,cycleId:v.cycleId||null,category:v.category,title:v.title,description:v.description,quantity:v.quantity,unit:v.unit,minimumOrder:v.minimumOrder,price:v.price,currency:v.currency,availableFrom:v.availableFrom,availableUntil:v.availableUntil||null,reach:v.reach,fulfillment:v.fulfillment,publicPrecision:v.publicPrecision});
  else if(kind==="publish")await s.publish(v.id,"published");
  else if(kind==="withdraw")await s.publish(v.id,"withdrawn");
  else if(kind==="request")await s.request({id:v.id,listingId:v.listingId,quantity:v.quantity,fulfillment:v.fulfillment,note:v.note});
  else if(kind==="transition")await s.transition({id:v.id,status:v.status});
  else if(kind==="revenue")await s.revenue(v.id);
  else throw new DomainError("Unknown marketplace action");
 }catch(e){const code=typeof e==="object"&&e!==null&&"code" in e?e.code:null;return {error:e instanceof ZodError?e.issues.map(i=>i.message).join("; "):e instanceof DomainError||e instanceof AuthorizationError?e.message:code==="23505"?"This request or active livestock listing already exists. Check your listings and orders.":code==="23514"?"Check availability, quantity, order status and your ledger currency before retrying.":code==="42501"?"Only the authorized buyer or seller can perform this action.":`Unable to save (ref: ${logActionFailure("marketplace",e)})`,values:v,attempt:state.attempt+1};}
 revalidatePath("/","layout");redirect("/marketplace/mine");
}
