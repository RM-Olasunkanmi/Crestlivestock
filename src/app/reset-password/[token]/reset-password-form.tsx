"use client";
import { useActionState } from "react";
import { resetPasswordAction } from "../../auth-actions";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, { error: "" });
  return (
    <form action={action} className="record-form">
      <input type="hidden" name="token" value={token} />
      <label>New password<input name="password" type="password" required autoComplete="new-password" minLength={10} maxLength={200} /></label>
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button type="submit" disabled={pending}>{pending ? "Resetting…" : "Set new password"}</button>
    </form>
  );
}
