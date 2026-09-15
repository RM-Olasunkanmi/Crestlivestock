"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { Farm } from "./nav-config";
import { IconChevronDown, IconFarm, IconOrg } from "./icons";

// Routes whose data is filtered by an optional `?farm=` query param rather than a path segment
// (see docs/FARM_CONTEXT_ARCHITECTURE.md). Switching farm on one of these pages must keep the
// user on the same section and swap the filter in place, not bounce them back to the dashboard.
const FARM_QUERY_ROUTES = ["/tasks", "/economics", "/cycles", "/environment", "/monitoring/observations"];

/**
 * Always-visible org/farm context control. Every screen renders this so a user is never left
 * wondering whether the record on screen is organization-wide or scoped to one farm — the
 * #1 CRITICAL finding in docs/CREST_LIVESTOCK_UX_AUDIT.md. There is no server-side "current
 * farm" session concept in this codebase, so farm scope is read back out of the URL: either a
 * `/farms/[id]` path segment, or a `?farm=` query param on one of FARM_QUERY_ROUTES.
 */
export function FarmSwitcher({ orgName, farms }: { orgName: string; farms: Farm[] }) {
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const farmPathMatch = /^\/farms\/([^/?]+)((?:\/.*)?)$/.exec(pathname);
  const queryRoute = FARM_QUERY_ROUTES.find(r => pathname === r || pathname.startsWith(`${r}/`));
  const farmIdInQuery = queryRoute ? searchParams?.get("farm") ?? undefined : undefined;
  const activeFarmId = farmPathMatch?.[1] ?? farmIdInQuery;
  const currentFarm = farms.find(f => f.id === activeFarmId);

  // Builds the destination for switching to `farmId` (or null for "All farms") from wherever the
  // user currently is: a `/farms/[id]/...` page keeps its sub-path with the id swapped, a
  // FARM_QUERY_ROUTES page keeps its other query params with `farm` set/cleared, and everything
  // else (Home, Market, a farm-less admin page) lands on the farm's operating center / Home.
  function hrefForFarm(farmId: string | null) {
    if (farmPathMatch) return farmId ? `/farms/${farmId}${farmPathMatch[2]}` : "/";
    if (queryRoute) {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      if (farmId) params.set("farm", farmId); else params.delete("farm");
      const qs = params.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    }
    return farmId ? `/farms/${farmId}` : "/";
  }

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
      <Link href={hrefForFarm(null)} role="menuitem" className={!activeFarmId ? "active" : ""} onClick={() => setOpen(false)}>
        <IconFarm /> All farms
      </Link>
      {farms.length > 0 && <p className="farm-switcher-heading">Farms</p>}
      <div className="farm-switcher-list">
        {farms.map(f => <Link key={f.id} href={hrefForFarm(f.id)} role="menuitem"
          className={f.id === activeFarmId ? "active" : ""} onClick={() => setOpen(false)}>
          <span>{f.name}</span><small>{f.status}</small>
        </Link>)}
        {!farms.length && <p className="farm-switcher-empty">No farms yet</p>}
      </div>
      <Link href="/organizations" role="menuitem" className="farm-switcher-switch-org" onClick={() => setOpen(false)}>Switch organization →</Link>
    </div>}
  </div>;
}
