import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../server/auth";
import { Heading } from "../view-components";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await currentUser()) redirect("/organizations");
  return <>
    <Heading eyebrow="ACCOUNT" title="Sign in" detail="Access your organization's farms, pens and evidence." />
    <div className="workspace"><section className="panel">
      <LoginForm />
      <p className="hint"><Link href="/forgot-password">Forgot your password?</Link></p>
      <p className="hint">No account yet? <Link href="/signup">Create an organization</Link>.</p>
    </section></div>
  </>;
}
