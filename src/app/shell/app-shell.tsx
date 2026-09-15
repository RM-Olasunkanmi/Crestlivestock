"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavIconKey, NavItem, Farm } from "./nav-config";
import { FarmSwitcher } from "./farm-switcher";
import {
  IconHome, IconFarm, IconTasks, IconMoney, IconMarket, IconProduction, IconMonitor,
  IconTeam, IconSettings, IconOrg, IconMore, IconMenu, IconClose, IconLogout, IconBell,
} from "./icons";

const icons: Record<NavIconKey, (p: { className?: string }) => React.ReactElement> = {
  home: IconHome, farm: IconFarm, tasks: IconTasks, money: IconMoney, market: IconMarket,
  production: IconProduction, monitor: IconMonitor, team: IconTeam, settings: IconSettings, org: IconOrg,
};

function isActive(pathname: string, item: NavItem) {
  const match = item.match ?? item.href;
  return match === "/" ? pathname === "/" : pathname.startsWith(match);
}

export function AppShell({
  orgName, farms, roleLabel, primary, secondary, logoutAction, children,
}: {
  orgName: string; farms: Farm[]; roleLabel: string; primary: NavItem[]; secondary: NavItem[];
  logoutAction: () => Promise<void>; children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const [moreOpen, setMoreOpen] = useState(false);
  const mobilePrimary = primary.slice(0, 4);

  return <div className="app-shell">
    <a className="skip" href="#main">Skip to content</a>

    <aside className="app-sidebar">
      <Link href="/" className="app-sidebar-brand"><span className="mark">CL</span><span>Crest Livestock</span></Link>
      <FarmSwitcher orgName={orgName} farms={farms} />
      <nav className="app-sidebar-nav" aria-label="Primary">
        {primary.map(item => {
          const Icon = icons[item.icon];
          const active = isActive(pathname, item);
          return <Link key={item.href} href={item.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
            <Icon /> {item.label}
          </Link>;
        })}
      </nav>
      {secondary.length > 0 && <>
        <p className="app-sidebar-heading">More</p>
        <nav className="app-sidebar-nav app-sidebar-nav-secondary" aria-label="More">
          {secondary.map(item => {
            const Icon = icons[item.icon];
            const active = isActive(pathname, item);
            return <Link key={item.href} href={item.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
              <Icon /> {item.label}
            </Link>;
          })}
        </nav>
      </>}
      <div className="app-sidebar-footer">
        <span className="badge">{roleLabel}</span>
      </div>
    </aside>

    <div className="app-main-col">
      <header className="app-topbar">
        <button type="button" className="app-topbar-menu-toggle" aria-label="Open menu" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
          <IconMenu />
        </button>
        <div className="app-topbar-farm-switcher"><FarmSwitcher orgName={orgName} farms={farms} /></div>
        <div className="app-topbar-spacer" />
        <Link href="/#attention" className="app-topbar-bell" aria-label="Needs attention"><IconBell /></Link>
        <span className="badge app-topbar-role">{roleLabel}</span>
        <form action={logoutAction}><button type="submit" className="link-button app-topbar-signout" aria-label="Sign out"><IconLogout /><span className="app-topbar-signout-label">Sign out</span></button></form>
      </header>
      <div className="notice">Signed in. Writes are attributed to your account.</div>
      <main id="main">{children}</main>
      <footer>CREST LIVESTOCK / OPERATIONS FOUNDATION · Durable records, traceable evidence.<br /><small>A Spatial Crest product</small></footer>
    </div>

    <nav className="app-bottom-nav" aria-label="Primary (mobile)">
      {mobilePrimary.map(item => {
        const Icon = icons[item.icon];
        const active = isActive(pathname, item);
        return <Link key={item.href} href={item.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
          <Icon /><span>{item.label}</span>
        </Link>;
      })}
      <button type="button" className={moreOpen ? "active" : ""} aria-expanded={moreOpen} onClick={() => setMoreOpen(v => !v)}>
        <IconMore /><span>More</span>
      </button>
    </nav>

    {moreOpen && <div className="app-more-sheet-backdrop" onClick={() => setMoreOpen(false)}>
      <div className="app-more-sheet" role="dialog" aria-modal="true" aria-label="More navigation" onClick={e => e.stopPropagation()}>
        <div className="app-more-sheet-head">
          <strong>More</strong>
          <button type="button" className="link-button" aria-label="Close" onClick={() => setMoreOpen(false)}><IconClose /></button>
        </div>
        <nav aria-label="All destinations">
          {[...primary, ...secondary].map(item => {
            const Icon = icons[item.icon];
            const active = isActive(pathname, item);
            return <Link key={item.href} href={item.href} className={active ? "active" : ""} onClick={() => setMoreOpen(false)}>
              <Icon /> {item.label}
            </Link>;
          })}
        </nav>
      </div>
    </div>}
  </div>;
}
