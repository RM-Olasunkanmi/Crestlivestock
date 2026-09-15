"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { resolveTaskContext } from "../server/context";
import { AuthorizationError, DomainError } from "../server/livestock";
import { logActionFailure } from "../server/observability";

// State always carries back the submitted field values so a failed submission (validation error,
// stale scope, revoked assignee) never loses what the operator typed — forms below use these as
// defaultValue on re-render instead of clearing on error.
export type TaskFormState = { error: string; values: Record<string, string> };

function text(data: FormData, key: string) { const v = data.get(key); return typeof v === "string" ? v : ""; }
function values(data: FormData, keys: string[]) { return Object.fromEntries(keys.map(k => [k, text(data, k)])); }

function describe(error: unknown): string {
  if (typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string" && error.digest.startsWith("NEXT_REDIRECT")) throw error;
  if (error instanceof ZodError) return error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ");
  if (error instanceof AuthorizationError) return error.message;
  if (error instanceof DomainError) return error.message;
  const requestId = logActionFailure("task-action", error);
  return `Unable to save (ref: ${requestId}). Check the server configuration and database connection; your entry was not saved. Retry using this form.`;
}

const taskFields = ["farmId", "zoneId", "penId", "title", "instructions", "taskType", "priority", "dueAt", "assignedToUserId"];

export async function createTaskAction(_state: TaskFormState, data: FormData): Promise<TaskFormState> {
  const submitted = values(data, taskFields);
  let taskId: string;
  try {
    const { service } = await resolveTaskContext();
    const id = crypto.randomUUID();
    const task = await service.create({
      id, farmId: submitted.farmId, zoneId: submitted.zoneId || null, penId: submitted.penId || null,
      title: submitted.title, instructions: submitted.instructions,
      taskType: submitted.taskType, priority: submitted.priority,
      dueAt: submitted.dueAt ? `${submitted.dueAt}${submitted.dueAt.endsWith("Z") ? "" : "Z"}` : null,
      assignedToUserId: submitted.assignedToUserId || null,
    });
    taskId = task.id;
  } catch (error) { return { error: describe(error), values: submitted }; }
  revalidatePath("/tasks");
  redirect(`/tasks/${taskId}?saved=1`);
}

export async function updateTaskAction(_state: TaskFormState, data: FormData): Promise<TaskFormState> {
  const submitted = values(data, ["id", ...taskFields.filter(f => f !== "farmId" && f !== "zoneId" && f !== "penId" && f !== "assignedToUserId")]);
  try {
    const { service } = await resolveTaskContext();
    await service.update({
      id: submitted.id, title: submitted.title, instructions: submitted.instructions,
      taskType: submitted.taskType, priority: submitted.priority,
      dueAt: submitted.dueAt ? `${submitted.dueAt}${submitted.dueAt.endsWith("Z") ? "" : "Z"}` : null,
    });
  } catch (error) { return { error: describe(error), values: submitted }; }
  revalidatePath(`/tasks/${submitted.id}`);
  redirect(`/tasks/${submitted.id}?saved=1`);
}

export async function assignTaskAction(_state: TaskFormState, data: FormData): Promise<TaskFormState> {
  const submitted = values(data, ["id", "assignedToUserId"]);
  try {
    const { service } = await resolveTaskContext();
    await service.assign({ id: submitted.id, assignedToUserId: submitted.assignedToUserId || null });
  } catch (error) { return { error: describe(error), values: submitted }; }
  revalidatePath(`/tasks/${submitted.id}`);
  redirect(`/tasks/${submitted.id}?saved=1`);
}

export async function transitionTaskAction(_state: TaskFormState, data: FormData): Promise<TaskFormState> {
  const submitted = values(data, ["id", "status", "note"]);
  try {
    const { service } = await resolveTaskContext();
    await service.transition({ id: submitted.id, status: submitted.status, note: submitted.note });
  } catch (error) { return { error: describe(error), values: submitted }; }
  revalidatePath(`/tasks/${submitted.id}`);
  redirect(`/tasks/${submitted.id}?saved=1`);
}

// One-click transition from a task list/card (e.g. "Start" / "Mark complete") — same transition
// rules as transitionTaskAction, but returns to the list instead of the detail page so field
// workers can move through several tasks without a detail-page detour. Only reachable for
// transitions that don't require a note (blocked/cancelled still require the full form).
export async function quickTransitionAction(data: FormData): Promise<void> {
  const submitted = values(data, ["id", "status", "returnTo"]);
  const { service } = await resolveTaskContext();
  await service.transition({ id: submitted.id, status: submitted.status, note: "" });
  revalidatePath("/tasks");
  redirect(submitted.returnTo || "/tasks");
}

const observationFields = ["farmId", "zoneId", "penId", "taskId", "category", "severity", "note", "observedAt"];

export async function observeAction(_state: TaskFormState, data: FormData): Promise<TaskFormState> {
  const submitted = values(data, observationFields);
  const redirectTo = submitted.taskId ? `/tasks/${submitted.taskId}` : "/tasks";
  try {
    const { service } = await resolveTaskContext();
    await service.observe({
      id: crypto.randomUUID(), farmId: submitted.farmId, zoneId: submitted.zoneId || null,
      penId: submitted.penId || null, taskId: submitted.taskId || null,
      category: submitted.category, severity: submitted.severity || null,
      note: submitted.note,
      observedAt: `${submitted.observedAt}${submitted.observedAt.endsWith("Z") ? "" : "Z"}`,
    });
  } catch (error) { return { error: describe(error), values: submitted }; }
  revalidatePath(redirectTo);
  redirect(`${redirectTo}?saved=1`);
}
