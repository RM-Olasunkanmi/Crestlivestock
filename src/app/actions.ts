"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError, z } from "zod";
import { resolveContext } from "../server/context";
import { AuthError } from "../server/auth";
import { AuthorizationError, DomainError } from "../server/livestock";
import { roleHasCapability, type Capability } from "../domain/auth";
import { logActionFailure } from "../server/observability";

export type SaveState = { error: string; values?: Record<string, string>; attempt?: number };
export async function saveRecord(kind: string, parentId: string, _state: SaveState, data: FormData): Promise<SaveState> {
  let destination = "/";
  const text = (key: string) => { const value = data.get(key); return typeof value === "string" ? value : ""; };
  const number = (key: string) => text(key).trim() === "" ? NaN : Number(text(key));
  const time = (key: string) => { const value=text(key); return value.endsWith("Z") ? value : `${value}Z`; };
  const values = Object.fromEntries(["name","code","description","species","capacity","eventType","quantity","occurredAt","observedCount","observedAt","note","source","country","adminRegion","adminDistrict","locality"].map(key => [key, text(key)]));
  const fail = (error: string): SaveState => ({ error, values, attempt: (_state.attempt ?? 0) + 1 });
  try {
    const context = await resolveContext();
    const service = context.service;
    const action = z.enum(["farm","zone","pen","event","count"]).parse(kind);
    const required: Capability = action === "event" || action === "count" ? "evidence.write" : "hierarchy.write";
    if (!roleHasCapability(context.role, required)) throw new AuthError(`Role '${context.role}' cannot perform this action`);
    const base = { name:text("name"),code:text("code") };
    if (action === "farm") {
      const farm = await service.createFarm({...base,description:text("description"),status:"active",
        country:text("country")||undefined,adminRegion:text("adminRegion")||undefined,
        adminDistrict:text("adminDistrict")||undefined,locality:text("locality")||undefined}); destination=`/farms/${farm.id}`;
    } else if (action === "zone") {
      const zone = await service.createZone({...base,farmId:parentId,description:text("description")}); destination=`/zones/${zone.id}`;
    } else if (action === "pen") {
      const pen = await service.createPen({...base,zoneId:parentId,species:text("species"),capacity:text("capacity") ? number("capacity") : undefined,status:"active"}); destination=`/pens/${pen.id}`;
    } else if (action === "event") {
      await service.recordEvent({id:text("id"),penId:parentId,eventType:text("eventType"),quantity:number("quantity"),occurredAt:time("occurredAt"),note:text("note"),source:text("source"),observationId:text("observationId") || undefined}); destination=`/pens/${parentId}`;
    } else {
      await service.recordCount({id:text("id"),penId:parentId,observedCount:number("observedCount"),observedAt:time("observedAt"),note:text("note"),source:text("source")}); destination=`/pens/${parentId}`;
    }
  } catch (error) {
    if (typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string" && error.digest.startsWith("NEXT_REDIRECT")) throw error;
    if (error instanceof ZodError) return fail(error.issues.map(i=>`${i.path.join(".")}: ${i.message}`).join("; "));
    if (error instanceof AuthError || error instanceof AuthorizationError || error instanceof DomainError) return fail(error.message);
    if (typeof error === "object" && error !== null && "code" in error) {
      if (error.code === "23505") return fail("This code or evidence reference already exists. Use a unique code; a count can only be reconciled once.");
      if (error.code === "23503" || error.code === "42501") return fail("The selected hierarchy or evidence reference is not available in this organization.");
      if (error.code === "23514") return fail("Record rejected: check chronology, quantity direction, available population and correction reason. Reconciliation must match a count at or after the latest event, with the exact variance.");
    }
    const requestId = logActionFailure("record-save", error, { kind });
    return fail(`Unable to save (ref: ${requestId}). Check the server configuration and database connection; your record was not confirmed. Retry using this form.`);
  }
  revalidatePath("/", "layout");
  redirect(`${destination}?saved=1`);
}
