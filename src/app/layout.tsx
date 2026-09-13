import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { currentUser } from "../server/auth";
import { logoutAction } from "./auth-actions";
export const metadata: Metadata = { title: "Crest Livestock · Operations", description: "Traceable livestock population and physical count evidence" };
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await currentUser();
  return <html lang="en"><body><a className="skip" href="#main">Skip to content</a>
    <header className="header">
      <Link className="brand" href="/"><span className="mark">CL</span><span>Crest Livestock<small>A SPATIAL CREST PRODUCT</small></span></Link>
      <nav aria-label="Primary">
        <Link href="/">Farms</Link>
        {user && <Link href="/tasks">Tasks</Link>}
        {user && <Link href="/cycles">Production</Link>}
        {user && <Link href="/economics">Economics</Link>}
        {user && <Link href="/environment">Environment</Link>}
        {user && <Link href="/organizations">Organizations</Link>}
        {user && <Link href="/organizations/members">Members</Link>}
      </nav>
      {user
        ? <form action={logoutAction}><button type="submit" className="link-button">Sign out</button></form>
        : <Link href="/login">Sign in</Link>}
    </header>
    <div className="notice">{user ? "Signed in. Writes are attributed to your account." : "Sign in required"}</div>
    <main id="main">{children}</main>
    <footer>CREST LIVESTOCK / OPERATIONS FOUNDATION · Durable records, traceable evidence.</footer>
  </body></html>;
}
