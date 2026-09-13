"use client";
import { useActionState } from "react";
import { updateMembershipAction } from "../../auth-actions";
import { canManageMembership, type Role } from "../../../domain/auth";

type Member = { id: string; user_id: string; email: string; role: Role; status: string };

export function MembershipRow({ member, actingRole, isSelf }: { member: Member; actingRole: Role; isSelf: boolean }) {
  const [state, action, pending] = useActionState(updateMembershipAction, { error: "" });
  const manageable = !isSelf && canManageMembership(actingRole, member.role);

  return (
    <tr>
      <td>{member.email}{isSelf && " (you)"}</td>
      <td>{member.role}</td>
      <td>{member.status}</td>
      <td>
        {manageable ? (
          <form key={state.attempt ?? 0} action={action} className="inline-form">
            <input type="hidden" name="membershipId" value={member.id} />
            <select name="role" aria-label={`Role for ${member.email}`} defaultValue={state.values?.role ?? member.role}>
              <option value="manager">Manager</option>
              <option value="supervisor">Supervisor</option>
              <option value="field_worker">Field worker</option>
              <option value="viewer">Viewer</option>
            </select>
            <select name="status" aria-label={`Status for ${member.email}`} defaultValue={state.values?.status ?? member.status}>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="revoked">Revoked</option>
            </select>
            <button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
            {state.error && <span role="alert" className="error">{state.error}</span>}
          </form>
        ) : <span className="muted">Not manageable</span>}
      </td>
    </tr>
  );
}
