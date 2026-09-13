import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../server/auth";
import { Heading } from "../view-components";
import { SignupForm } from "./signup-form";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  if (await currentUser()) redirect("/organizations");
  return <>
    <Heading eyebrow="ACCOUNT" title="Create your organization" detail="This creates your account and makes you the owner of a new organization. Existing organizations require an invite from their owner or manager." />
    <div className="workspace"><section className="panel">
      <SignupForm />
      <p className="hint">Already have an account? <Link href="/login">Sign in</Link>.</p>
    </section></div>
  </>;
}
