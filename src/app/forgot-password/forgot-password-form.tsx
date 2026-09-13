"use client";
import { useActionState } from "react";
import { requestPasswordResetAction } from "../auth-actions";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, { error: "" });
  if (state.values?.sent) {
    return <p className="hint">If an account exists for that email, a password reset link has been sent. Check the address and try again if it does not arrive shortly.</p>;
  }
  return (
    <form action={action} className="record-form">
      <label>Email<input name="email" type="email" required autoComplete="username" maxLength={254} /></label>
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button type="submit" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}
