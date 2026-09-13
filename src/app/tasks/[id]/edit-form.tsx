"use client";
import { useActionState } from "react";
import { updateTaskAction, type TaskFormState } from "../../task-actions";
import { taskTypes, priorities, label } from "../../../domain/tasks";

const initial: TaskFormState = { error: "", values: {} };

type EditableTask = { id: string; title: string; instructions: string; task_type: string; priority: string; due_at: Date | string | null };

export function EditTaskForm({ task }: { task: EditableTask }) {
  const [state, action, pending] = useActionState(updateTaskAction, initial);
  const value = (key: string, fallback: string) => state.values[key] ?? fallback;
  return <form action={action} className="record-form">
    <input type="hidden" name="id" value={task.id} />
    <label>Title<input name="title" required maxLength={160} defaultValue={value("title", task.title)} /></label>
    <label>Instructions<textarea name="instructions" maxLength={4000} defaultValue={value("instructions", task.instructions)} /></label>
    <label>Task type
      <select name="taskType" defaultValue={value("taskType", task.task_type)}>
        {taskTypes.map(t => <option key={t} value={t}>{label(t)}</option>)}
      </select>
    </label>
    <label>Priority
      <select name="priority" defaultValue={value("priority", task.priority)}>
        {priorities.map(p => <option key={p} value={p}>{label(p)}</option>)}
      </select>
    </label>
    <label>Due (optional, UTC)
      <input name="dueAt" type="datetime-local" step={1} defaultValue={value("dueAt", task.due_at ? new Date(task.due_at).toISOString().slice(0, 19) : "")} />
    </label>
    {state.error && <p role="alert" className="error">{state.error}</p>}
    <button type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
  </form>;
}
