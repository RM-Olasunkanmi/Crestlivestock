import { Heading } from "../../view-components";
import { ResetPasswordForm } from "./reset-password-form";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <>
    <Heading eyebrow="ACCOUNT" title="Set a new password" detail="Choose a new password for your account." />
    <div className="workspace"><section className="panel">
      <ResetPasswordForm token={token} />
    </section></div>
  </>;
}
