import Link from "next/link";
export default function NotFound() { return <section className="panel"><h1>Location not found</h1><p>This location is not available in this organization.</p><Link href="/">Return to farms</Link></section>; }
