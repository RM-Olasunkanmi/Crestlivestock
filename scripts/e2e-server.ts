import { spawn } from "node:child_process";
import { embeddedDatabase } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { seedDemo } from "../src/server/seed";
import { startFakeStorageServer } from "./fake-storage-server";
// Isolated from the developer's .data/crest. Never reset operational evidence.
async function main() {
  const dir=".data/e2e";
  const db=embeddedDatabase(dir);
  try { await migrate(db); await seedDemo(db); } finally { await db.close(); }
  // A local fake Supabase Storage server, not a real provider -- lets e2e exercise the real
  // SupabaseCaptureStorage HTTP adapter (upload/sign/fetch/delete) end-to-end without needing real
  // Supabase credentials. See fake-storage-server.ts and docs/STORAGE_AND_SPATIAL_UI_HANDOFF.md.
  // 3101 is taken by restart.spec.ts's own independently-spawned app process; use a different port.
  const storagePort=3102;
  const storageServer=startFakeStorageServer(storagePort);
  const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3100"],{stdio:"inherit",env:{...process.env,CREST_LOCAL_PRODUCTION_TEST:"true",CREST_DEMO_MODE:"true",DEMO_ORGANIZATION_SLUG:"crest-demo",DATABASE_DRIVER:"pglite",PGLITE_DATA_DIR:dir,SESSION_SECRET:"e2e-test-only-secret-not-for-production-use-000000",SUPABASE_URL:`http://127.0.0.1:${storagePort}`,SUPABASE_SERVICE_ROLE_KEY:"e2e-fake-service-role-key-not-real",PEN_CAPTURE_BUCKET:"pen-captures-e2e"}});
  process.on("SIGTERM",()=>{child.kill();storageServer.close();}); process.on("SIGINT",()=>{child.kill();storageServer.close();});
  child.on("exit",code=>{storageServer.close();process.exitCode=code ?? 1;});
}
main().catch(error=>{console.error(error);process.exitCode=1;});
