"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { resolveContext } from "../server/context";
import { database } from "../server/database";
import { FarmProfileService } from "../server/farm-profile";
import { AuthorizationError, DomainError } from "../server/livestock";
import { logActionFailure } from "../server/observability";
import type { ProductState } from "./product-form";
export async function farmProfileAction(kind:string,state:ProductState,data:FormData):Promise<ProductState> {
  const values=Object.fromEntries([...data.entries()].filter((e):e is [string,string]=>typeof e[1]==="string"));
  let destination="/";
  const {membership:m}=await resolveContext();
  try {
    const service=new FarmProfileService(database(),m.organizationId,m.userId);
    if(kind==="setup") {
      const farm=await service.setup({id:values.id,name:values.name,country:values.country,adminRegion:values.adminRegion,adminDistrict:values.adminDistrict,locality:values.locality,areas:JSON.parse(values.areas??"[]"),sensors:values.sensors});
      destination=`/farms/${farm.id}${values.sensors==="connect"?"?connect=1":""}`;
    } else if(kind==="profile") {
      await service.update({farmId:values.farmId,country:values.country,adminRegion:values.adminRegion,adminDistrict:values.adminDistrict,locality:values.locality,species:data.getAll("species")});
      destination=`/farms/${values.farmId}`;
    } else if(kind==="access") {
      await service.restrictMember({userId:values.userId,restricted:values.restricted==="true",farmIds:data.getAll("farmId")});
      destination="/organizations/members";
    } else throw new DomainError("Unknown farm action");
  } catch(error) {
    const message=error instanceof ZodError?error.issues.map(i=>i.message).join("; "):error instanceof DomainError||error instanceof AuthorizationError?error.message:`Unable to save (ref: ${logActionFailure("farm-profile",error)})`;
    return {error:message,values,attempt:state.attempt+1};
  }
  revalidatePath("/","layout"); redirect(destination);
}
