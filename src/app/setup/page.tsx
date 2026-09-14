import { redirect } from "next/navigation";
import { resolveContext } from "../../server/context";
import { roleHasCapability } from "../../domain/auth";
import { Heading } from "../view-components";
import { SetupForm } from "./setup-form";
export default async function SetupPage(){
  const {role}=await resolveContext(); if(!roleHasCapability(role,"hierarchy.write"))redirect("/");
  return <><Heading eyebrow="GET STARTED" title="Set up your farm" detail="Start with a name. Add livestock now or later. Sensors and mapping are optional."/><section className="panel"><SetupForm requestId={crypto.randomUUID()}/></section></>;
}
