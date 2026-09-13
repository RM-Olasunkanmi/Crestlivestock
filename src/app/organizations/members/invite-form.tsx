"use client";
import { useActionState } from "react";
import { inviteAction } from "../../auth-actions";

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteAction, { error: "" });
  return (
    <form key={state.attempt ?? 0} action={action} className="record-form">
      <label>Email<input name="email" defaultValue={state.values?.email ?? ""} type="email" required maxLength={254} /></label>
      <label>Role
        <select name="role" defaultValue={state.values?.role ?? "field_worker"}>
          <option value="manager">Manager</option>
          <option value="supervisor">Supervisor</option>
          <option value="field_worker">Field worker</option>
          <option value="viewer">Viewer</option>
        </select>
      </label>
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button type="submit" disabled={pending}>{pending ? "Adding…" : "Add member"}</button>
    </form>
  );
}
