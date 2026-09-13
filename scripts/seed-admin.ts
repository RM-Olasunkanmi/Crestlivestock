import { configuredDatabase } from "../src/server/database";
import { seedDevAdmin } from "../src/server/seed";

// Development-only. Refuses outright against a production environment so this can never create
// (or report) the development admin account against a live deployment.
const EMAIL = process.env.DEV_ADMIN_EMAIL ?? "admin@crestlivestock.local";
const PASSWORD = process.env.DEV_ADMIN_PASSWORD ?? "CrestAdmin2026!";
const ORGANIZATION_NAME = process.env.DEV_ADMIN_ORG_NAME ?? "Crest Livestock Demo";
const ORGANIZATION_SLUG = process.env.DEV_ADMIN_ORG_SLUG ?? "crest-livestock-demo";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed a development admin account with NODE_ENV=production.");
  }
  const db = configuredDatabase(true);
  try {
    const result = await seedDevAdmin(db, { email: EMAIL, password: PASSWORD, organizationName: ORGANIZATION_NAME, organizationSlug: ORGANIZATION_SLUG });
    if (!result.created) {
      console.log(`Development admin already exists (unchanged): ${EMAIL} (user ${result.userId})`);
      return;
    }
    console.log("Development admin account created:");
    console.log(`  email:        ${EMAIL}`);
    console.log(`  organization: ${ORGANIZATION_NAME} (${result.organizationId})`);
    console.log(`  role:         owner`);
    console.log("This account is for local/dev testing only. Do not use it in production.");
  } finally {
    await db.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
