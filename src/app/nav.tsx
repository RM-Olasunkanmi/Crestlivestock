"use client";
import { useState } from "react";
import Link from "next/link";

export type NavLink = { href: string; label: string };

/**
 * Primary links get the mobile bottom bar + the desktop header. `more` links (organization/
 * membership administration) are farmer-irrelevant day-to-day, so they live behind a drawer on
 * both layouts instead of crowding the main row.
 */
export function PrimaryNav({ primary, more }: { primary: readonly NavLink[]; more: readonly NavLink[] }) {
  const [open, setOpen] = useState(false);
  const hasMore = more.length > 0;
  return <>
    <nav aria-label="Primary" className="desktop-nav">
      {primary.map(l => <Link key={l.href} href={l.href}>{l.label}</Link>)}
      {hasMore && <button type="button" className="link-button nav-more-toggle" aria-expanded={open} onClick={() => setOpen(v => !v)}>More</button>}
    </nav>
    {hasMore && (
      <div className={`nav-drawer${open ? " open" : ""}`} aria-hidden={!open}>
        <nav aria-label="More">
          {more.map(l => <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>)}
        </nav>
      </div>
    )}
    <nav aria-label="Primary (mobile)" className="mobile-bottom-nav">
      {primary.slice(0, 4).map(l => <Link key={l.href} href={l.href}>{l.label}</Link>)}
      {hasMore && <button type="button" className="link-button" aria-expanded={open} onClick={() => setOpen(v => !v)}>More</button>}
    </nav>
  </>;
}
