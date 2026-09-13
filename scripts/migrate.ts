import { configuredDatabase } from "../src/server/database";
import { migrate } from "../src/server/migrations";
async function main() {
  const db = configuredDatabase(true);
  try { await migrate(db); console.log("Migrations applied and checksums verified."); }
  finally { await db.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
