import { redirect } from "next/navigation";
import { currentUser, listMemberships } from "../../server/auth";
import { Empty, Heading } from "../view-components";
import { selectOrganizationAction } from "../auth-actions";
import { NewOrganizationForm } from "./new-organization-form";

export const dynamic = "force-dynamic";

const statusLabel: Record<string, string> = { active: "Active", invited: "Invited", suspended: "Suspended", revoked: "Revoked" };

export default async function OrganizationsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const memberships = await listMemberships(user.userId);
  const usable = memberships.filter(m => m.status === "active");

  return <>
    <Heading eyebrow="ACCOUNT" title="Your organizations" detail="Pick the organization to work in. Suspended or revoked memberships cannot be selected." />
    <div className="workspace">
      <section>
        <h2>Memberships <span className="muted">{memberships.length}</span></h2>
        {!memberships.length && <Empty>You are not a member of any organization yet.</Empty>}
        <div className="cards">
          {memberships.map(m => (
            <form key={m.organizationId} action={selectOrganizationAction} className="card" style={{ display: "block" }}>
              <input type="hidden" name="organizationId" value={m.organizationId} />
              <span className="eyebrow">{m.organizationSlug} · {m.role}</span>
              <h3>{m.organizationName}</h3>
              <p>Status: {statusLabel[m.status] ?? m.status}</p>
              {m.status === "active"
                ? <button type="submit" className="link-label">Open →</button>
                : <span className="link-label muted">Not available</span>}
            </form>
          ))}
        </div>
        {!usable.length && memberships.length > 0 && <Empty>None of your memberships are currently active. Ask an owner or manager to restore access.</Empty>}
      </section>
      <section className="panel"><h2>Create a new organization</h2><NewOrganizationForm /></section>
    </div>
  </>;
}
