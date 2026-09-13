"use client";
import { useActionState } from "react";
import { transitionTaskAction, type TaskFormState } from "../../task-actions";

const initial: TaskFormState = { error: "", values: {} };

export function TransitionForm({ taskId, status, buttonLabel, requireNote = false, variant = "default" }: {
  taskId: string; status: string; buttonLabel: string; requireNote?: boolean; variant?: "default" | "danger";
}) {
  const [state, action, pending] = useActionState(transitionTaskAction, initial);
  return <form action={action} className="transition-form">
    <input type="hidden" name="id" value={taskId} />
    <input type="hidden" name="status" value={status} />
    <label>{requireNote ? "Reason (required)" : "Note (optional)"}
      <textarea name="note" required={requireNote} maxLength={2000} defaultValue={state.values.note} />
    </label>
    {state.error && <p role="alert" className="error">{state.error}</p>}
    <button type="submit" disabled={pending} className={variant === "danger" ? "button-danger" : undefined}>
      {pending ? "Saving…" : buttonLabel}
    </button>
  </form>;
}
