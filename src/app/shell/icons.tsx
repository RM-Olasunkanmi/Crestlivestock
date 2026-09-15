// Minimal, dependency-free stroke icon set (24x24, 1.75px stroke) used throughout the app shell.
// A single hand-authored set instead of a third-party icon package or emoji, per the design
// system's "one consistent icon set" rule — see docs/CREST_LIVESTOCK_DESIGN_SYSTEM.md.
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;
const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function IconHome(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M3.5 11.5 12 4l8.5 7.5" /><path d="M5.5 9.5V19a1 1 0 0 0 1 1H10v-5a2 2 0 0 1 4 0v5h3.5a1 1 0 0 0 1-1V9.5" /></svg>; }
export function IconFarm(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M3 20V10l6-4 6 4v10" /><path d="M9 20v-6h4v6" /><path d="M15 20V8l6-3v15" /></svg>; }
export function IconTasks(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="m8.5 12 2.2 2.2L16 9.5" /></svg>; }
export function IconMoney(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><rect x="3" y="6.5" width="18" height="11" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M7 6.5V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v.5" /></svg>; }
export function IconMarket(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M4 9V5.5h16V9" /><path d="M4 9h16l-.9 9.1a2 2 0 0 1-2 1.9H6.9a2 2 0 0 1-2-1.9L4 9Z" /><path d="M9 12.5a3 3 0 0 0 6 0" /></svg>; }
export function IconProduction(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M3 21V9l4-2v5l4-2v5l4-2v5l4-2v8" /><path d="M3 21h18" /></svg>; }
export function IconMonitor(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /><path d="m7 12 2.5-3L12 11l2-4 3 5" /></svg>; }
export function IconTeam(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><circle cx="9" cy="8" r="3" /><path d="M2.5 19.5c0-3 3-5 6.5-5s6.5 2 6.5 5" /><circle cx="17.5" cy="9" r="2.3" /><path d="M15.5 12.3c2.3.4 4 2 4 4.2" /></svg>; }
export function IconSettings(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" /></svg>; }
export function IconMore(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></svg>; }
export function IconChevronDown(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="m6 9 6 6 6-6" /></svg>; }
export function IconBell(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M6 10a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 14 6 10Z" /><path d="M10 18.5a2 2 0 0 0 4 0" /></svg>; }
export function IconMenu(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M4 6.5h16M4 12h16M4 17.5h16" /></svg>; }
export function IconClose(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>; }
export function IconPlus(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M12 5v14M5 12h14" /></svg>; }
export function IconAlert(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M12 3.5 22 20H2Z" /><path d="M12 10v4.5M12 17.2v.1" /></svg>; }
export function IconArrowRight(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M4 12h16M14 6l6 6-6 6" /></svg>; }
export function IconOrg(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><rect x="4" y="3" width="10" height="18" rx="1.5" /><path d="M8 7h2M8 11h2M8 15h2" /><path d="M14 10h6v11h-6" /></svg>; }
export function IconLogout(p: IconProps) { return <svg {...base} aria-hidden="true" {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></svg>; }
