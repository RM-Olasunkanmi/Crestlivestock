import type { Database } from "./database";
import { LivestockService } from "./livestock";
import { createAccount } from "./auth";

export async function seedDemo(db: Database, slug = "crest-demo") {
  const [existing] = await db.query<{ id: string; is_demo: boolean }>("SELECT id,is_demo FROM organizations WHERE slug=$1", [slug]);
  if (existing) {
    if (!existing.is_demo) throw new Error("Refusing to seed a non-demo organization");
    return existing.id; // Never reset existing evidence or duplicate a seed.
  }
  // Entire seed is atomic. The service uses a transaction-bound adapter.
  return db.transaction(async tx => {
    const [org] = await tx.query<{ id: string }>("INSERT INTO organizations(name,slug,is_demo) VALUES ('Crest Demonstration Operation',$1,true) RETURNING id", [slug]);
    const scopedDb: Database = { ...tx, transaction: work => work(tx), close: async () => {} };
    const service = new LivestockService(scopedDb, org.id);
    const farm = await service.createFarm({ name: "Demo Farm Alpha", code: "DEMO-ALPHA", description: "Synthetic development fixture. Not real farm evidence." });
    const zone = await service.createZone({ farmId: farm.id, name: "Broiler Zone A", code: "ZONE-A" });
    const pen = await service.createPen({ zoneId: zone.id, name: "Pen A1", code: "PEN-A1", species: "Chicken / broiler", capacity: 600 });
    await service.createPen({ zoneId: zone.id, name: "Pen A2", code: "PEN-A2", species: "Chicken / broiler", capacity: 600 });
    const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
    await service.recordEvent({ id: crypto.randomUUID(), penId: pen.id, eventType: "opening_balance", quantity: 480, occurredAt: ago(7), source: "DEMO seed", note: "Synthetic placement" });
    await service.recordEvent({ id: crypto.randomUUID(), penId: pen.id, eventType: "mortality", quantity: -3, occurredAt: ago(2), source: "DEMO seed" });
    await service.recordCount({ id: crypto.randomUUID(), penId: pen.id, observedCount: 475, observedAt: ago(1), source: "DEMO seed", note: "Synthetic physical count; variance intentionally unreconciled" });
    return org.id;
  });
}

export type DevAdminOptions = { email: string; password: string; organizationName: string; organizationSlug: string };
export type DevAdminResult = { userId: string; organizationId: string; created: boolean };

// Development-only: creates one real, authenticated `owner` account (through the same createAccount
// path as /signup) for exercising the real authenticated app locally, never a production database
// (callers must gate that themselves, e.g. refusing NODE_ENV=production). Idempotent by email: if
// the account already exists this makes no change at all — no reset, no duplicate, no role change —
// and simply reports the existing user and organization instead.
export async function seedDevAdmin(db: Database, options: DevAdminOptions): Promise<DevAdminResult> {
  const [existingUser] = await db.query<{ id: string }>("SELECT id FROM users WHERE email=$1", [options.email]);
  if (existingUser) {
    // Look up the account's own organization by membership, not by the slug passed this run: the
    // account already exists exactly because an earlier run created it, and its real organization
    // must win over whatever slug this call happened to be given.
    const [membership] = await db.query<{ organization_id: string }>(
      "SELECT organization_id FROM organization_memberships WHERE user_id=$1 ORDER BY created_at LIMIT 1", [existingUser.id],
    );
    return { userId: existingUser.id, organizationId: membership?.organization_id ?? "", created: false };
  }
  const account = await createAccount(options.email, options.password, options.organizationName, options.organizationSlug, db);
  return { userId: account.userId, organizationId: account.organizationId, created: true };
}
