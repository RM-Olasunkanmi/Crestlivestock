import Link from "next/link";

export function formatDate(value: Date | string) {
  return new Date(value).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

export function Breadcrumb({ items }: { items: { href: string; name: string }[] }) {
  return <nav className="breadcrumb" aria-label="Breadcrumb">
    <Link href="/">Farms</Link>
    {items.map(item => <span key={item.href}> / <Link href={item.href}>{item.name}</Link></span>)}
  </nav>;
}

// `scope` names the farm this page's data is drawn from, or null for an explicit "All farms"
// aggregate -- the #1 CRITICAL audit finding was that a page could look farm-scoped while quietly
// serving organization-wide data. Omit `scope` entirely for pages with no farm concept at all
// (e.g. Home, Market); pass it whenever the page's data is filtered by farm one way or the other.
export function Heading({ eyebrow, title, detail, scope }: { eyebrow: string; title: string; detail: string; scope?: { id: string; name: string } | null }) {
  return <div className="heading">
    <p className="eyebrow">{eyebrow}</p><h1>{title}</h1>
    {scope !== undefined && <p className="heading-scope">{scope ? scope.name : "All farms"}</p>}
    <p>{detail}</p>
  </div>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function LocationCard({ href, code, name, detail, action }: {
  href: string; code: string; name: string; detail?: string; action: string;
}) {
  return <Link className="card" href={href}>
    <span className="eyebrow">{code}</span><h3>{name}</h3>
    {detail && <p>{detail}</p>}<span className="link-label">{action} →</span>
  </Link>;
}
