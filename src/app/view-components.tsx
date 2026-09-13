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

export function Heading({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return <div className="heading">
    <p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{detail}</p>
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
