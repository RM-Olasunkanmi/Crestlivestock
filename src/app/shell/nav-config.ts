// Shared nav data shape. Kept dependency-free (no icon components here) so this file can be
// imported from the server layout; src/app/shell/app-shell.tsx (a client component) maps
// `icon` keys to actual SVG icon components.
export type NavIconKey =
  | "home" | "farm" | "tasks" | "money" | "market" | "production"
  | "monitor" | "team" | "settings" | "org";

export type NavItem = { href: string; label: string; icon: NavIconKey; match?: string };

export type Farm = { id: string; name: string; code: string; status: string };
