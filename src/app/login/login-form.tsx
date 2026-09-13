"use client";
import { useActionState } from "react";
import { loginAction } from "../auth-actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, { error: "" });
  return (
    <form action={action} className="record-form">
      <label>Email<input name="email" type="email" required autoComplete="username" maxLength={254} /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" minLength={10} maxLength={200} /></label>
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
