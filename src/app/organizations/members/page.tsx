import { redirect } from "next/navigation";
import { AuthError, currentUser, requireMembership, serviceFor } from "../../../server/auth";
import { roleHasCapability } from "../../../domain/auth";
import { Heading } from "../../view-components";
import { InviteForm } from "./invite-form";
import { MembershipRow } from "./membership-row";
import { FarmProfileService } from "../../../server/farm-profile";
import { database } from "../../../server/database";
import { FarmAccessForm } from "../../farm-profile-form";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/organizations");
  let membership;
  try { membership = await requireMembership(user.organizationId); }
  catch (error) { if (error instanceof AuthError) redirect("/organizations"); throw error; }
  if (!roleHasCapability(membership.role, "membership.manage")) {
    return <>
      <Heading eyebrow="ORGANIZATION" title="Members" detail="You do not have permission to manage members." />
    </>;
  }
  const members = await serviceFor(membership).listMembers();
  const farms = await serviceFor(membership).farms();
  const access = await new FarmProfileService(database(),membership.organizationId,membership.userId).accessSettings();

  return <>
    <Heading eyebrow="ORGANIZATION" title="Members" detail="Owners and managers can add members, change roles, and suspend or revoke access. Nobody can change their own membership here." />
    <div className="workspace">
      <section>
        <h2>Members <span className="muted">{members.length}</span></h2>
        <table className="table">
          <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {members.map(m => <MembershipRow key={m.id} member={m} actingRole={membership.role} isSelf={m.user_id === membership.userId} />)}
          </tbody>
        </table>
      </section>
      <section className="panel"><h2>Add member</h2>
        <p className="hint">The person must already have a Crest Livestock account (they can create one via Sign Up, then you add them here — no email invite is sent yet).</p>
        <InviteForm />
      </section>
    </div>
    <section className="panel"><h2>Staff farm access</h2><p>Existing members retain organization-wide access until restricted here. Owners and managers manage the whole portfolio.</p>{members.filter(m=>!["owner","manager"].includes(m.role)).map(m=>{const setting=access.find(a=>a.user_id===m.user_id);return <details key={m.id}><summary>{m.email}</summary><FarmAccessForm userId={m.user_id} restricted={setting?.farm_restricted??false} farmIds={setting?.farm_ids??[]} farms={farms}/></details>;})}</section>
  </>;
}
