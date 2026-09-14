// Adversarial DB-boundary tests for migration 021 (crest_can_write_evidence / evidence_capability
// RESTRICTIVE policy on population_events and physical_count_observations), closing the H1 gap
// from docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md: role/capability enforcement for population-ledger
// writes was previously TypeScript-only, with no DB-level mirror. These tests deliberately bypass
// LivestockService/OperationScope entirely for the bypass-focused cases, issuing raw SQL as
// crest_app with hand-set session context -- exactly the exploit scenario the audit described --
// to prove the database itself, not just the app layer, rejects an unauthorized write.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { embeddedDatabase, postgresDatabase, type Database } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { serviceFor } from "../src/server/auth";
import { createAccount } from "../src/server/auth";
import type { Role } from "../src/domain/auth";

let db: Database;
const email = () => `user-${crypto.randomUUID()}@example.com`;
const password = "correct-horse-battery-staple";
// A few seconds in the past, not exactly "now": the chronological-order trigger compares against
// the database server's own clock_timestamp(), and a real hosted server can be a little ahead of
// or behind this machine's clock. A small safety margin avoids flaking on clock skew without
// weakening what the test proves.
const pastNow = () => new Date(Date.now() - 15000).toISOString();

async function orgWithPen() {
  const owner = await createAccount(email(), password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
  const ownerService = serviceFor({ userId: owner.userId, organizationId: owner.organizationId, role: "owner" }, db);
  const farm = await ownerService.createFarm({ name: "Farm", code: `F-${crypto.randomUUID().slice(0, 6).toUpperCase()}`, status: "active" });
  const zone = await ownerService.createZone({ farmId: farm.id, name: "Zone", code: "Z" });
  const pen = await ownerService.createPen({ zoneId: zone.id, name: "Pen", code: "P", species: "Chicken" });
  await ownerService.recordEvent({ id: crypto.randomUUID(), penId: pen.id, eventType: "opening_balance", quantity: 100, occurredAt: pastNow(), source: "test" });
  return { owner, ownerService, farm, zone, pen };
}

async function invite(ownerService: ReturnType<typeof serviceFor>, role: Role) {
  const slugRole = role.replace(/_/g, "-");
  const account = await createAccount(email(), password, `${role} Org`, `${slugRole}-${crypto.randomUUID().slice(0, 8)}`, db);
  const userEmail = (await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1", [account.userId]))[0].email;
  await ownerService.invite({ email: userEmail, role }, "owner");
  return account;
}

// Deliberately bypasses LivestockService/OperationScope entirely: this is a raw INSERT run as
// crest_app with hand-set session context, exactly like the audit's adversarial script did.
async function rawInsertMortality(orgId: string, userId: string | null, penId: string, quantity = -1) {
  return db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    await tx.query("SELECT set_config('crest.organization_id',$1,true)", [orgId]);
    await tx.query("SELECT set_config('crest.user_id',$1,true)", [userId ?? ""]);
    return tx.query(
      "INSERT INTO population_events(id,organization_id,pen_id,event_type,quantity,occurred_at,note,source,observation_id,created_by_user_id) VALUES ($1,$2,$3,'mortality',$4,now(),null,'bypass-test',null,$5) RETURNING *",
      [crypto.randomUUID(), orgId, penId, quantity, userId],
    );
  });
}

describe("population ledger DB-level authorization backstop (migration 021)", () => {
  beforeAll(async () => {
    db = process.env.TEST_DATABASE_URL ? postgresDatabase(process.env.TEST_DATABASE_URL) : embeddedDatabase();
    await migrate(db);
  });
  afterAll(async () => { await db?.close(); });

  it("1. owner is allowed to write via direct SQL under crest_app (DB independently confirms the role)", async () => {
    const { owner, pen } = await orgWithPen();
    await expect(rawInsertMortality(owner.organizationId, owner.userId, pen.id)).resolves.toHaveLength(1);
  });

  it("2. manager is allowed to write via direct SQL under crest_app", async () => {
    const { owner, ownerService, pen } = await orgWithPen();
    const manager = await invite(ownerService, "manager");
    await expect(rawInsertMortality(owner.organizationId, manager.userId, pen.id)).resolves.toHaveLength(1);
  });

  it("3. field worker is allowed, matching the app's own evidence.write capability rule", async () => {
    const { owner, ownerService, pen } = await orgWithPen();
    const worker = await invite(ownerService, "field_worker");
    await expect(rawInsertMortality(owner.organizationId, worker.userId, pen.id)).resolves.toHaveLength(1);
  });

  it("4. viewer is rejected at the DB layer even via direct SQL, independent of the app", async () => {
    const { owner, ownerService, pen } = await orgWithPen();
    const viewer = await invite(ownerService, "viewer");
    await expect(rawInsertMortality(owner.organizationId, viewer.userId, pen.id)).rejects.toThrow();
  });

  it("5. an unrelated tenant/organization cannot write into another org's pen", async () => {
    const { pen } = await orgWithPen();
    const other = await createAccount(email(), password, "Other Org", `other-${crypto.randomUUID().slice(0, 8)}`, db);
    await expect(rawInsertMortality(other.organizationId, other.userId, pen.id)).rejects.toThrow();
  });

  it("6. a caller claiming 'owner' in the app while DB membership is a lower role is rejected at both layers", async () => {
    const { owner, ownerService, pen } = await orgWithPen();
    const worker = await invite(ownerService, "field_worker"); // true DB role
    // App layer: LivestockService re-derives the role from the DB every call and refuses a forged claim.
    const forgedService = serviceFor({ userId: worker.userId, organizationId: owner.organizationId, role: "owner" }, db);
    await expect(forgedService.recordEvent({ id: crypto.randomUUID(), penId: pen.id, eventType: "mortality", quantity: -1, occurredAt: pastNow(), source: "forged" })).rejects.toThrow("Membership changed");
    // DB layer: the RLS policy never even receives a role claim -- only crest.user_id -- and looks
    // up the real role itself, so a viewer cannot elevate by any claim made outside the database.
    const viewer = await invite(ownerService, "viewer");
    await expect(rawInsertMortality(owner.organizationId, viewer.userId, pen.id)).rejects.toThrow();
  });

  it("7. cross-farm unauthorized write is rejected for a farm-restricted member", async () => {
    const { owner, ownerService, farm, pen } = await orgWithPen();
    const otherFarm = await ownerService.createFarm({ name: "Other Farm", code: `OF-${crypto.randomUUID().slice(0, 6).toUpperCase()}`, status: "active" });
    const otherZone = await ownerService.createZone({ farmId: otherFarm.id, name: "Zone", code: "Z2" });
    const otherPen = await ownerService.createPen({ zoneId: otherZone.id, name: "Pen", code: "P2", species: "Chicken" });
    await ownerService.recordEvent({ id: crypto.randomUUID(), penId: otherPen.id, eventType: "opening_balance", quantity: 5, occurredAt: pastNow(), source: "test" });
    const worker = await invite(ownerService, "field_worker");
    await db.query("UPDATE organization_memberships SET farm_restricted=true WHERE organization_id=$1 AND user_id=$2", [owner.organizationId, worker.userId]);
    await db.query("INSERT INTO farm_member_access(organization_id,user_id,farm_id,granted_by_user_id) VALUES ($1,$2,$3,$4)", [owner.organizationId, worker.userId, farm.id, owner.userId]);
    // Allowed on the farm the worker is explicitly granted...
    await expect(rawInsertMortality(owner.organizationId, worker.userId, pen.id)).resolves.toHaveLength(1);
    // ...rejected on a different farm in the same org, even though field_worker has evidence.write.
    await expect(rawInsertMortality(owner.organizationId, worker.userId, otherPen.id)).rejects.toThrow();
  });

  it("8. direct SQL bypass attempt (raw INSERT as crest_app carrying a non-privileged viewer identity, never touching the service layer) is rejected", async () => {
    const { owner, ownerService, pen } = await orgWithPen();
    const viewer = await invite(ownerService, "viewer");
    await expect(rawInsertMortality(owner.organizationId, viewer.userId, pen.id)).rejects.toThrow();
  });

  it("9. a valid authorized event still succeeds end to end through the normal service", async () => {
    const { ownerService, pen } = await orgWithPen();
    await expect(ownerService.recordEvent({ id: crypto.randomUUID(), penId: pen.id, eventType: "mortality", quantity: -2, occurredAt: pastNow(), source: "field" })).resolves.toMatchObject({ event_type: "mortality" });
  });

  it("10. the population ledger remains append-only: UPDATE and DELETE are rejected even for the owner", async () => {
    const { owner, pen } = await orgWithPen();
    const [row] = await rawInsertMortality(owner.organizationId, owner.userId, pen.id);
    const asOwner = (sql: string) => db.transaction(async tx => {
      await tx.query("SET LOCAL ROLE crest_app");
      await tx.query("SELECT set_config('crest.organization_id',$1,true)", [owner.organizationId]);
      await tx.query("SELECT set_config('crest.user_id',$1,true)", [owner.userId]);
      return tx.query(sql, [row.id]);
    });
    await expect(asOwner("UPDATE population_events SET note='tampered' WHERE id=$1")).rejects.toThrow();
    await expect(asOwner("DELETE FROM population_events WHERE id=$1")).rejects.toThrow();
  });
});
