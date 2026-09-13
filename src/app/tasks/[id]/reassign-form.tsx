"use client";
import { useActionState } from "react";
import { assignTaskAction, type TaskFormState } from "../../task-actions";

const initial: TaskFormState = { error: "", values: {} };

export function ReassignForm({ taskId, currentAssignee, members }: {
  taskId: string; currentAssignee: string | null; members: { user_id: string; email: string }[];
}) {
  const [state, action, pending] = useActionState(assignTaskAction, initial);
  return <form action={action} className="inline-form">
    <input type="hidden" name="id" value={taskId} />
    <select name="assignedToUserId" aria-label="Assign to" defaultValue={state.values.assignedToUserId ?? currentAssignee ?? ""}>
      <option value="">Unassigned</option>
      {members.map(m => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}
    </select>
    <button type="submit" disabled={pending}>{pending ? "Saving…" : "Reassign"}</button>
    {state.error && <span role="alert" className="error">{state.error}</span>}
  </form>;
}
