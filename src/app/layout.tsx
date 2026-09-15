import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { currentUser, verifyActiveMembership, listMemberships, serviceFor, AuthError } from "../server/auth";
import { database } from "../server/database";
import { roleHasCapability, type Role } from "../domain/auth";
import { logoutAction } from "./auth-actions";
import { AppShell } from "./shell/app-shell";
import type { NavItem } from "./shell/nav-config";

export const metadata: Metadata = { title: "Crest Livestock · Operations", description: "Traceable livestock population and physical count evidence" };

const roleLabel: Record<Role, string> = { owner: "Owner", manager: "Manager", supervisor: "Supervisor", field_worker: "Field worker", viewer: "Viewer" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await currentUser();
  let role: Role | null = null;
  let orgName: string | null = null;
  let farms: { id: string; name: string; code: string; status: string }[] = [];

  if (user?.organizationId) {
    try { role = await verifyActiveMembership(database(), user.userId, user.organizationId); }
    catch (e) { if (!(e instanceof AuthError)) throw e; }
    if (role) {
      const memberships = await listMemberships(user.userId);
      orgName = memberships.find(m => m.organizationId === user.organizationId)?.organizationName ?? null;
      try { farms = await serviceFor({ userId: user.userId, organizationId: user.organizationId, role }).farms(); }
      catch { farms = []; }
    }
  }

  // IA rebuild (docs/CREST_LIVESTOCK_UX_REDESIGN.md §Navigation): a small set of farmer-facing
  // top-level concepts in the sidebar/mobile bar, with admin/config destinations grouped as
  // "More" — visible on the desktop sidebar (not hidden behind a click, unlike the previous
  // single-row nav's drawer), and reachable via the mobile "More" sheet.
  const primary: NavItem[] = [];
  const secondary: NavItem[] = [];
  if (user && role) {
    primary.push({ href: "/", label: "Home", icon: "home", match: "/" });
    primary.push({ href: "/tasks", label: "Tasks", icon: "tasks" });
    primary.push({ href: "/marketplace", label: "Market", icon: "market" });
    if (roleHasCapability(role, "economics.read")) primary.push({ href: "/economics", label: "Money", icon: "money" });
    primary.push({ href: "/cycles", label: "Production", icon: "production" });

    if (roleHasCapability(role, "sensor.manage")) secondary.push({ href: "/environment", label: "Monitoring", icon: "monitor" });
    if (roleHasCapability(role, "membership.manage")) secondary.push({ href: "/organizations/members", label: "Team", icon: "team" });
    secondary.push({ href: "/organizations", label: "Organizations", icon: "org" });
    if (roleHasCapability(role, "hierarchy.write")) secondary.push({ href: "/integrations", label: "Integrations", icon: "settings" });
  }

  if (!user || !role) {
    return <html lang="en"><body>
      <a className="skip" href="#main">Skip to content</a>
      <header className="header">
        <Link className="brand" href="/"><span className="mark">CL</span><span>Crest Livestock</span></Link>
        {!user && <Link href="/login">Sign in</Link>}
      </header>
      <main id="main">{children}</main>
      <footer>CREST LIVESTOCK / OPERATIONS FOUNDATION · Durable records, traceable evidence.<br /><small>A Spatial Crest product</small></footer>
    </body></html>;
  }

  return <html lang="en"><body>
    <AppShell orgName={orgName ?? "Your organization"} farms={farms} roleLabel={roleLabel[role]}
      primary={primary} secondary={secondary} logoutAction={logoutAction}>
      {children}
    </AppShell>
  </body></html>;
}
