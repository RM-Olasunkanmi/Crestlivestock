"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Farm } from "./nav-config";
import { IconChevronDown, IconFarm, IconOrg } from "./icons";

/**
 * Always-visible org/farm context control. Every screen renders this so a user is never left
 * wondering whether the record on screen is organization-wide or scoped to one farm — the
 * #1 CRITICAL finding in docs/CREST_LIVESTOCK_UX_AUDIT.md. There is no server-side "current
 * farm" session concept in this codebase (farm scope lives in the URL, e.g. /farms/[id]), so
 * this reads the current farm from the pathname and otherwise shows "All farms".
 */
export function FarmSwitcher({ orgName, farms }: { orgName: string; farms: Farm[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const farmIdInPath = /^\/farms\/([^/]+)/.exec(pathname ?? "")?.[1];
  const currentFarm = farms.find(f => f.id === farmIdInPath);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return <div className="farm-switcher" ref={ref}>
    <button type="button" className="farm-switcher-trigger" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(v => !v)}>
      <IconOrg />
      <span className="farm-switcher-label">
        <strong>{orgName}</strong>
        <small>{currentFarm ? currentFarm.name : "All farms"}</small>
      </span>
      <IconChevronDown className="farm-switcher-caret" />
    </button>
    {open && <div className="farm-switcher-menu" role="menu">
      <p className="farm-switcher-heading">{orgName}</p>
      <Link href="/" role="menuitem" className={!farmIdInPath ? "active" : ""} onClick={() => setOpen(false)}>
        <IconFarm /> All farms
      </Link>
      {farms.length > 0 && <p className="farm-switcher-heading">Farms</p>}
      <div className="farm-switcher-list">
        {farms.map(f => <Link key={f.id} href={`/farms/${f.id}`} role="menuitem"
          className={f.id === farmIdInPath ? "active" : ""} onClick={() => setOpen(false)}>
          <span>{f.name}</span><small>{f.status}</small>
        </Link>)}
        {!farms.length && <p className="farm-switcher-empty">No farms yet</p>}
      </div>
      <Link href="/organizations" role="menuitem" className="farm-switcher-switch-org" onClick={() => setOpen(false)}>Switch organization →</Link>
    </div>}
  </div>;
}
