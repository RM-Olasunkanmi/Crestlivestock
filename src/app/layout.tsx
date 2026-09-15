import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { currentUser,verifyActiveMembership,listMemberships,AuthError } from "../server/auth";
import { database } from "../server/database";
import { roleHasCapability,type Role } from "../domain/auth";
import { logoutAction } from "./auth-actions";
import { PrimaryNav,type NavLink } from "./nav";
export const metadata: Metadata = { title: "Crest Livestock · Operations", description: "Traceable livestock population and physical count evidence" };
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await currentUser();
  let role:Role|null=null;
  let orgName:string|null=null;
  if(user?.organizationId){
    try{role=await verifyActiveMembership(database(),user.userId,user.organizationId);}catch(e){if(!(e instanceof AuthError))throw e;}
    if(role){const memberships=await listMemberships(user.userId);orgName=memberships.find(m=>m.organizationId===user.organizationId)?.organizationName??null;}
  }
  const primary:NavLink[]=[];
  if(user){
    primary.push({href:"/",label:"Home"});
    primary.push({href:"/tasks",label:"Tasks"});
    if(role&&roleHasCapability(role,"economics.read"))primary.push({href:"/economics",label:"Money"});
    primary.push({href:"/marketplace",label:"Market"});
    primary.push({href:"/cycles",label:"Production"});
    if(role&&roleHasCapability(role,"sensor.manage"))primary.push({href:"/environment",label:"Monitoring"});
  }
  const more:NavLink[]=[];
  if(user){
    more.push({href:"/organizations",label:"Organizations"});
    if(role&&roleHasCapability(role,"membership.manage"))more.push({href:"/organizations/members",label:"Team"});
  }
  return <html lang="en"><body><a className="skip" href="#main">Skip to content</a>
    <header className="header">
      <Link className="brand" href="/"><span className="mark">CL</span><span>Crest Livestock{orgName&&<small>{orgName}</small>}</span></Link>
      {user && <PrimaryNav primary={primary} more={more}/>}
      {user
        ? <form action={logoutAction}><button type="submit" className="link-button">Sign out</button></form>
        : <Link href="/login">Sign in</Link>}
    </header>
    <div className="notice">{user ? "Signed in. Writes are attributed to your account." : "Sign in required"}</div>
    <main id="main">{children}</main>
    <footer>CREST LIVESTOCK / OPERATIONS FOUNDATION · Durable records, traceable evidence.<br/><small>A Spatial Crest product</small></footer>
  </body></html>;
}
