import { configuredDatabase } from "../src/server/database";
import { seedDemo } from "../src/server/seed";
async function main() {
  if (process.env.CREST_DEMO_MODE !== "true" || !process.env.DEMO_ORGANIZATION_SLUG) throw new Error("Seed requires explicit CREST_DEMO_MODE=true and DEMO_ORGANIZATION_SLUG");
  const db = configuredDatabase(true);
  try { console.log("DEMO organization:", await seedDemo(db, process.env.DEMO_ORGANIZATION_SLUG)); }
  finally { await db.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
