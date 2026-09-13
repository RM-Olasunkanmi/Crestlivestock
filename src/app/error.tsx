"use client";
export default function ErrorPage({reset}:{reset:()=>void}) { return <section className="panel"><h1>Workspace unavailable</h1><p>The database or local demo configuration could not be loaded. Check the server log and follow docs/DEVELOPMENT.md to configure, migrate and seed the database.</p><button onClick={reset}>Try again</button></section>; }
