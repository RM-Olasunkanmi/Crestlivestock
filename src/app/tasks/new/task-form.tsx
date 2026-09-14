"use client";
import { useActionState, useState } from "react";
import { createTaskAction, type TaskFormState } from "../../task-actions";
import { taskTypes, priorities, label } from "../../../domain/tasks";

type Option = { id: string; name: string; farm_id?: string; zone_id?: string };
type Member = { user_id: string; email: string };

const initial: TaskFormState = { error: "", values: {} };

export function TaskForm({ farms, zones, pens, members, canAssign }: {
  farms: Option[]; zones: Option[]; pens: Option[]; members: Member[]; canAssign: boolean;
}) {
  const [state, action, pending] = useActionState(createTaskAction, initial);
  const [farmId, setFarmId] = useState(state.values.farmId ?? "");
  const [zoneId, setZoneId] = useState(state.values.zoneId ?? "");
  const availableZones = zones.filter(z => z.farm_id === farmId);
  const availablePens = pens.filter(p => p.zone_id === zoneId);

  return <form action={action} className="record-form">
    <label>Farm
      <select name="farmId" required value={farmId} onChange={e => { setFarmId(e.target.value); setZoneId(""); }}>
        <option value="" disabled>Choose a farm</option>
        {farms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
    </label>
    <label>Zone (optional)
      <select name="zoneId" value={zoneId} onChange={e => setZoneId(e.target.value)} disabled={!farmId}>
        <option value="">No specific zone</option>
        {availableZones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
      </select>
    </label>
    <label>Location (optional)
      <select name="penId" defaultValue={state.values.penId ?? ""} disabled={!zoneId}>
        <option value="">No specific location</option>
        {availablePens.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
    <label>Title<input name="title" required maxLength={160} defaultValue={state.values.title} /></label>
    <label>Instructions<textarea name="instructions" maxLength={4000} defaultValue={state.values.instructions} /></label>
    <label>Task type
      <select name="taskType" defaultValue={state.values.taskType || "inspection"}>
        {taskTypes.map(t => <option key={t} value={t}>{label(t)}</option>)}
      </select>
    </label>
    <label>Priority
      <select name="priority" defaultValue={state.values.priority || "normal"}>
        {priorities.map(p => <option key={p} value={p}>{label(p)}</option>)}
      </select>
    </label>
    <label>Due (optional, UTC)<input name="dueAt" type="datetime-local" step={1} defaultValue={state.values.dueAt} /></label>
    {canAssign && <label>Assign to (optional)
      <select name="assignedToUserId" defaultValue={state.values.assignedToUserId ?? ""}>
        <option value="">Leave unassigned</option>
        {members.map(m => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}
      </select>
    </label>}
    {state.error && <p role="alert" className="error">{state.error}</p>}
    <button type="submit" disabled={pending}>{pending ? "Saving…" : "Create task"}</button>
  </form>;
}
