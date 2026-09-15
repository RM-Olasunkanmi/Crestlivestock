export const dynamic = "force-dynamic";

// Cheap liveness probe for Render's deploy-promotion health check: proves only that the Next.js
// process is up and serving requests. No auth, no database query, no storage/network call, no
// filesystem read -- must return instantly so a slow dependency never blocks promotion of an
// otherwise-healthy instance. For the deeper dependency checks (database, migrations, storage
// configuration), see GET /api/readiness. See docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md, Health Check.
export async function GET() {
  return Response.json({ status: "ok" }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
