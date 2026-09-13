"use client";
import { useActionState } from "react";
import { signupAction } from "../auth-actions";

export function SignupForm() {
  const [state, action, pending] = useActionState(signupAction, { error: "" });
  return (
    <form action={action} className="record-form">
      <label>Email<input name="email" type="email" required autoComplete="username" maxLength={254} /></label>
      <label>Password<input name="password" type="password" required autoComplete="new-password" minLength={10} maxLength={200} />
        <small>At least 10 characters.</small>
      </label>
      <label>Organization name<input name="organizationName" required maxLength={120} placeholder="Acme Farms" /></label>
      <label>Organization slug<input name="organizationSlug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={60} placeholder="acme-farms" />
        <small>Lowercase letters, numbers and hyphens. Used to identify your organization.</small>
      </label>
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button type="submit" disabled={pending}>{pending ? "Creating…" : "Create organization"}</button>
    </form>
  );
}
