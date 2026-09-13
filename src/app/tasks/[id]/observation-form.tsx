"use client";
import { useActionState } from "react";
import { observeAction, type TaskFormState } from "../../task-actions";
import { observationCategories, severities, label } from "../../../domain/tasks";

const initial: TaskFormState = { error: "", values: {} };

export function ObservationForm({ taskId, farmId, zoneId, penId, now }: {
  taskId: string; farmId: string; zoneId: string | null; penId: string | null; now: string;
}) {
  const [state, action, pending] = useActionState(observeAction, initial);
  return <form action={action} className="record-form">
    <input type="hidden" name="taskId" value={taskId} />
    <input type="hidden" name="farmId" value={farmId} />
    <input type="hidden" name="zoneId" value={zoneId ?? ""} />
    <input type="hidden" name="penId" value={penId ?? ""} />
    <label>Category
      <select name="category" defaultValue={state.values.category || "general"}>
        {observationCategories.map(c => <option key={c} value={c}>{label(c)}</option>)}
      </select>
    </label>
    <label>Severity (optional)
      <select name="severity" defaultValue={state.values.severity ?? ""}>
        <option value="">Not specified</option>
        {severities.map(s => <option key={s} value={s}>{label(s)}</option>)}
      </select>
    </label>
    <label>What did you observe?<textarea name="note" required maxLength={4000} defaultValue={state.values.note} /></label>
    <label>Observed at (UTC)<input name="observedAt" type="datetime-local" step={1} required defaultValue={state.values.observedAt || now} /></label>
    {state.error && <p role="alert" className="error">{state.error}</p>}
    <button type="submit" disabled={pending}>{pending ? "Saving…" : "Add observation"}</button>
  </form>;
}
