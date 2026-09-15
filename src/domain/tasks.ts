import { z } from "zod";

export const taskTypes = ["inspection", "feeding", "water_check", "health_check", "sanitation", "maintenance", "livestock_count", "mortality_check", "environmental_check", "sensor_check", "general"] as const;
export const priorities = ["low", "normal", "high", "urgent"] as const;
export const taskStatuses = ["open", "assigned", "in_progress", "blocked", "completed", "cancelled"] as const;
export type TaskStatus = typeof taskStatuses[number];
export const observationCategories = ["livestock_health", "livestock_behaviour", "mortality", "feed", "water", "sanitation", "environment", "equipment", "infrastructure", "sensor", "safety", "general"] as const;
export const severities = ["normal", "concern", "urgent"] as const;
export const label = (value: string) => value.replaceAll("_", " ");
export const transitions: Record<TaskStatus, readonly TaskStatus[]> = {
  open: ["assigned", "cancelled"], assigned: ["open", "in_progress", "cancelled"],
  in_progress: ["blocked", "completed", "cancelled"], blocked: ["in_progress", "cancelled"],
  completed: [], cancelled: [],
};
export const canTransition = (from: TaskStatus, to: TaskStatus) => transitions[from].includes(to);
export const isOverdue = (task: { due_at: Date | string | null; status: TaskStatus }, now = new Date()) =>
  task.due_at !== null && new Date(task.due_at) < now && !["completed", "cancelled"].includes(task.status);
export const scopeSchema = z.object({ farmId: z.uuid(), zoneId: z.uuid().nullable(), penId: z.uuid().nullable() });
const fields = {
  title: z.string().trim().min(1).max(160), instructions: z.string().trim().max(4000),
  taskType: z.enum(taskTypes), priority: z.enum(priorities), dueAt: z.iso.datetime().nullable(),
};
export const taskSchema = scopeSchema.extend({ id: z.uuid(), ...fields, assignedToUserId: z.uuid().nullable(), sensorId: z.uuid().nullable().default(null) }).strict()
  .refine(v => !v.penId || !!v.zoneId, { path: ["penId"], message: "Choose a zone for this pen" });
export const taskUpdateSchema = z.object({ id: z.uuid(), ...fields }).strict();
export const assignmentSchema = z.object({ id: z.uuid(), assignedToUserId: z.uuid().nullable() }).strict();
export const transitionSchema = z.object({ id: z.uuid(), status: z.enum(taskStatuses), note: z.string().trim().max(2000) }).strict()
  .refine(v => !["blocked", "cancelled"].includes(v.status) || v.note.length > 0, { path: ["note"], message: "Explain why the task is blocked or cancelled" });
export const observationSchema = scopeSchema.extend({
  id: z.uuid(), taskId: z.uuid().nullable(), category: z.enum(observationCategories), severity: z.enum(severities).nullable(),
  note: z.string().trim().min(1).max(4000), observedAt: z.iso.datetime().refine(v => Date.parse(v) <= Date.now(), "Observed time cannot be in the future"),
}).strict().refine(v => !v.penId || !!v.zoneId, { path: ["penId"], message: "Choose a zone for this pen" });
export const taskFilterSchema = z.object({
  view: z.enum(["active", "mine", "today", "upcoming", "open", "in_progress", "overdue", "completed", "all"]).default("today"),
  status: z.enum(taskStatuses).optional(), assignee: z.uuid().optional(), farm: z.uuid().optional(),
  priority: z.enum(priorities).optional(), page: z.coerce.number().int().min(1).max(10000).default(1),
}).strict();
