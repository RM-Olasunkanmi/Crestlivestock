import Link from "next/link";
import { Heading } from "../view-components";
import { ForgotPasswordForm } from "./forgot-password-form";

export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return <>
    <Heading eyebrow="ACCOUNT" title="Reset your password" detail="We'll email a link to set a new password." />
    <div className="workspace"><section className="panel">
      <ForgotPasswordForm />
      <p className="hint"><Link href="/login">Back to sign in</Link></p>
    </section></div>
  </>;
}
