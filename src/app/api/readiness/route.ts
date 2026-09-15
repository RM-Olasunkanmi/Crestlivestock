import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { database } from "../../../server/database";
import { configuredCaptureStorage } from "../../../server/capture-storage";

export const dynamic = "force-dynamic";

// Deliberately returns only coarse statuses -- never a hostname, credential, SQL error message or
// bucket name. Anyone can hit this route unauthenticated (it is a deep readiness probe), so it
// must not become a reconnaissance tool. See docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md, Health Check.
//
// This is NOT the Render deployment health check -- it queries the database and reads the
// filesystem on every hit, which is too slow/expensive to run on every deploy-promotion probe.
// Render's healthCheckPath is the cheap liveness check at /api/health. Use this endpoint for
// manual/monitoring verification that the app's dependencies (not just the process) are healthy.
export async function GET() {
  let db: "ok" | "unavailable" = "unavailable";
  let migrations: "current" | "pending" | "unknown" = "unknown";
  try {
    migrations = await database().transaction(async tx => {
      await tx.query("SET LOCAL ROLE crest_app");
      const [{ count }] = await tx.query<{ count: string }>("SELECT count(*)::text AS count FROM schema_migrations");
      const files = (await readdir(resolve("db/migrations"))).filter(n => n.endsWith(".sql"));
      return Number(count) >= files.length ? "current" as const : "pending" as const;
    });
    db = "ok";
  } catch { /* db stays "unavailable"; migrations stays "unknown" */ }

  // Configuration-only check (no network call to the storage provider on every readiness hit): does
  // the app have what it needs to construct a storage client at all.
  let storage: "configured" | "unconfigured";
  try { configuredCaptureStorage(); storage = "configured"; }
  catch { storage = "unconfigured"; }

  const healthy = db === "ok" && migrations !== "pending";
  return Response.json(
    { status: healthy ? "ok" : "degraded", db, migrations, storage },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
