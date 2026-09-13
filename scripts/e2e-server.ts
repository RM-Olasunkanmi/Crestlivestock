import { spawn } from "node:child_process";
import { embeddedDatabase } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { seedDemo } from "../src/server/seed";
// Isolated from the developer's .data/crest. Never reset operational evidence.
async function main() {
  const dir=".data/e2e";
  const db=embeddedDatabase(dir);
  try { await migrate(db); await seedDemo(db); } finally { await db.close(); }
  const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3100"],{stdio:"inherit",env:{...process.env,CREST_LOCAL_PRODUCTION_TEST:"true",CREST_DEMO_MODE:"true",DEMO_ORGANIZATION_SLUG:"crest-demo",DATABASE_DRIVER:"pglite",PGLITE_DATA_DIR:dir,SESSION_SECRET:"e2e-test-only-secret-not-for-production-use-000000"}});
  process.on("SIGTERM",()=>child.kill()); process.on("SIGINT",()=>child.kill());
  child.on("exit",code=>{process.exitCode=code ?? 1;});
}
main().catch(error=>{console.error(error);process.exitCode=1;});
