import { z } from "zod";

export const idSchema = z.uuid();
export const eventTypes = ["opening_balance", "acquisition", "birth", "mortality", "sale", "slaughter", "adjustment", "reconciliation"] as const;
export type EventType = typeof eventTypes[number];
const timestamp = z.iso.datetime({ offset: true }).refine(value => Date.parse(value) <= Date.now(), "Timestamp cannot be in the future");
const note = z.string().trim().max(2000).optional();
const source = z.string().trim().min(1).max(200);
export const eventSchema = z.object({
  id: idSchema, penId: idSchema, eventType: z.enum(eventTypes),
  quantity: z.number().int().min(-2147483647).max(2147483647).refine(n => n !== 0, "Quantity must not be zero"),
  occurredAt: timestamp, note, source, observationId: idSchema.optional(),
}).strict().superRefine((value, ctx) => {
  const positive = ["opening_balance", "acquisition", "birth"].includes(value.eventType);
  const negative = ["mortality", "sale", "slaughter"].includes(value.eventType);
  if ((positive && value.quantity < 0) || (negative && value.quantity > 0)) ctx.addIssue({ code: "custom", path: ["quantity"], message: "Additions must be positive; removals must be negative" });
  if (["adjustment", "reconciliation"].includes(value.eventType) && !value.note) ctx.addIssue({ code: "custom", path: ["note"], message: "A correction requires a reason" });
  if ((value.eventType === "reconciliation") !== Boolean(value.observationId)) ctx.addIssue({ code: "custom", path: ["observationId"], message: "Only reconciliation requires a physical observation reference" });
});
export const countSchema = z.object({ id: idSchema, penId: idSchema, observedCount: z.number().int().min(0).max(2147483647), observedAt: timestamp, note, source }).strict();
export type PopulationEventInput = z.infer<typeof eventSchema>;
export type LedgerEntry = { event_type: EventType; quantity: number; occurred_at: Date | string };
export function expectedPopulation(events: readonly LedgerEntry[]): number {
  let total = 0;
  let latest = -Infinity;
  for (const [index, event] of events.entries()) {
    const time = new Date(event.occurred_at).getTime();
    if (!Number.isFinite(time) || time < latest) throw new Error("Ledger must be chronological");
    if (event.event_type === "opening_balance" && index !== 0) throw new Error("Opening balance must be first");
    if (!Number.isInteger(event.quantity) || event.quantity === 0) throw new Error("Invalid ledger quantity");
    if (["opening_balance", "acquisition", "birth"].includes(event.event_type) && event.quantity < 0) throw new Error("Invalid addition direction");
    if (["mortality", "sale", "slaughter"].includes(event.event_type) && event.quantity > 0) throw new Error("Invalid removal direction");
    total += event.quantity;
    if (total < 0 || total > 2147483647) throw new Error("Population would be outside the valid range");
    latest = time;
  }
  return total;
}
export const hierarchySchema = z.object({
  name: z.string().trim().min(1).max(120), code: z.string().regex(/^[A-Z0-9_-]{1,32}$/),
  description: z.string().trim().max(2000).optional(),
});
const optionalLocationField = z.string().trim().max(120).optional();
export const farmSchema = hierarchySchema.extend({
  status: z.enum(["active", "inactive"]).default("active"),
  // Administrative geography (docs/PRODUCT_CONSTITUTION.md #3, #9): all optional, all completable
  // later. Deliberately distinct from farm_geo_features' WGS84 geometry -- see migration 015.
  country: optionalLocationField, adminRegion: optionalLocationField,
  adminDistrict: optionalLocationField, locality: optionalLocationField,
}).strict();
export const zoneSchema = hierarchySchema.extend({ farmId: idSchema }).strict();
export const penSchema = hierarchySchema.omit({ description: true }).extend({ zoneId: idSchema, capacity: z.number().int().positive().max(2147483647).optional(), species: z.string().trim().min(1).max(80), status: z.enum(["active", "inactive"]).default("active") }).strict();
