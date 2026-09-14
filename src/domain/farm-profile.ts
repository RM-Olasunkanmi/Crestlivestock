import { z } from "zod";
const place = z.string().trim().max(120).default("");
export const farmProfileSchema = z.object({
  farmId: z.uuid(), country: place, adminRegion: place, adminDistrict: place, locality: place,
  species: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
}).strict();
export const farmSetupSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1).max(120), country: place,
  adminRegion: place, adminDistrict: place, locality: place,
  areas: z.array(z.object({ species: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(120), quantity: z.number().int().min(0).max(2147483647),
  }).strict()).max(30).default([]),
  sensors: z.enum(["not_now", "later", "connect"]).default("not_now"),
}).strict();
export const farmAccessSchema = z.object({ userId: z.uuid(), restricted: z.boolean(), farmIds: z.array(z.uuid()).max(500) }).strict();
export const automationCapabilities = ["environment", "water", "feed", "camera", "counts", "behaviour", "gateway", "integrations"] as const;
// Capability readiness is distinct from ownership of a device or payment status.
export type AutomationCapability = { key: typeof automationCapabilities[number]; mode: "MANUAL" | "ASSISTED" | "AUTOMATED"; verifiedAt: string | null; source: string };
