"use client";
import { useActionState } from "react";
import { createOrganizationAction } from "../auth-actions";

export function NewOrganizationForm() {
  const [state, action, pending] = useActionState(createOrganizationAction, { error: "" });
  return (
    <form action={action} className="record-form">
      <label>Organization name<input name="organizationName" required maxLength={120} /></label>
      <label>Organization slug<input name="organizationSlug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={60} /></label>
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button type="submit" disabled={pending}>{pending ? "Creating…" : "Create organization"}</button>
    </form>
  );
}
