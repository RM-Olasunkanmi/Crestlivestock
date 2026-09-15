import { beforeAll, afterAll, it, expect } from "vitest";
import { embeddedDatabase, postgresDatabase, type Database } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { createAccount, serviceFor } from "../src/server/auth";
import { EconomicsService } from "../src/server/economics";
import { CycleService } from "../src/server/cycles";
import { SensorService } from "../src/server/sensors";
import { AnimalIntelligenceService } from "../src/server/animal-intelligence";
import { resolveFarmScope } from "../src/server/context";

// This suite exists to close the exact gap the farm-context session was scoped to fix: a farm
// selected in the UI must only ever surface that farm's own Money/Production/Monitoring
// evidence, never another farm's (even one in the same organization), and a forged/foreign/
// invalid `?farm=` id must be safely ignored rather than trusted. See
// docs/FARM_CONTEXT_ARCHITECTURE.md.

let db: Database;
beforeAll(async () => { db = process.env.TEST_DATABASE_URL ? postgresDatabase(process.env.TEST_DATABASE_URL) : embeddedDatabase(); await migrate(db); });
afterAll(async () => { await db.close(); });

// Builds one organization with two real farms (Farm A / Farm B), each with its own zone and pen,
// so every service under test has two genuinely distinct farm_id scopes to isolate between.
async function twoFarmFixture() {
  const key = crypto.randomUUID();
  const owner = await createAccount(`${key}@example.test`, "strong-test-password", "Farm Context", `fc-${key}`, db);
  const livestock = serviceFor({ ...owner, role: "owner" }, db);
  const farmA = await livestock.createFarm({ name: "Epe Poultry Farm", code: "EPE" });
  const zoneA = await livestock.createZone({ name: "Zone A", code: "ZA", farmId: farmA.id });
  const penA = await livestock.createPen({ name: "Pen A", code: "PA", zoneId: zoneA.id, species: "Poultry" });
  const farmB = await livestock.createFarm({ name: "Abeokuta Goat Farm", code: "ABK" });
  const zoneB = await livestock.createZone({ name: "Zone B", code: "ZB", farmId: farmB.id });
  const penB = await livestock.createPen({ name: "Pen B", code: "PB", zoneId: zoneB.id, species: "Goat" });
  return { owner, livestock, farmA, zoneA, penA, farmB, zoneB, penB };
}

it("economics overview isolates farm A from farm B and All-farms sees both", async () => {
  const f = await twoFarmFixture();
  const e = new EconomicsService(db, f.owner.organizationId, f.owner.userId);
  await e.record({ id: crypto.randomUUID(), farmId: f.farmA.id, zoneId: null, penId: null, cycleId: null, kind: "expense", category: "feed", amount: "10.00", currency: "USD", quantity: null, unit: null, description: "Farm A feed", occurredAt: new Date().toISOString() });
  await e.record({ id: crypto.randomUUID(), farmId: f.farmB.id, zoneId: null, penId: null, cycleId: null, kind: "expense", category: "feed", amount: "500.00", currency: "USD", quantity: null, unit: null, description: "Farm B feed", occurredAt: new Date().toISOString() });
  const onlyA = await e.overview(null, f.farmA.id);
  expect(onlyA.summary.expenses).toBe("10.00");
  expect(onlyA.records).toHaveLength(1);
  expect(onlyA.records[0].farm_id).toBe(f.farmA.id);
  const onlyB = await e.overview(null, f.farmB.id);
  expect(onlyB.summary.expenses).toBe("500.00");
  const allFarms = await e.overview(null, null);
  expect(allFarms.summary.expenses).toBe("510.00");
});

it("production cycles list isolates farm A from farm B", async () => {
  const f = await twoFarmFixture();
  const cycles = new CycleService(db, f.owner.organizationId, f.owner.userId);
  await cycles.create({ id: crypto.randomUUID(), farmId: f.farmA.id, zoneId: null, penId: null, name: "Farm A batch", code: "CA", species: "Poultry", productionType: "broiler", startAt: new Date().toISOString(), plannedEndAt: null, notes: "" });
  await cycles.create({ id: crypto.randomUUID(), farmId: f.farmB.id, zoneId: null, penId: null, name: "Farm B batch", code: "CB", species: "Goat", productionType: "grow_out", startAt: new Date().toISOString(), plannedEndAt: null, notes: "" });
  const onlyA = await cycles.list(f.farmA.id);
  expect(onlyA.map(c => c.name)).toEqual(["Farm A batch"]);
  const onlyB = await cycles.list(f.farmB.id);
  expect(onlyB.map(c => c.name)).toEqual(["Farm B batch"]);
  expect(await cycles.list(null)).toHaveLength(2);
});

it("sensor monitoring overview isolates farm A from farm B", async () => {
  const f = await twoFarmFixture();
  const s = new SensorService(db, f.owner.organizationId, f.owner.userId);
  const deviceA = await s.register({ id: crypto.randomUUID(), farmId: f.farmA.id, zoneId: f.zoneA.id, penId: f.penA.id, name: "A-Sensor", externalDeviceId: "A-1", deviceType: "environment", manufacturer: null, model: null, installedAt: null, staleAfterMinutes: 15, offlineAfterMinutes: 60 });
  await s.register({ id: crypto.randomUUID(), farmId: f.farmB.id, zoneId: f.zoneB.id, penId: f.penB.id, name: "B-Sensor", externalDeviceId: "B-1", deviceType: "environment", manufacturer: null, model: null, installedAt: null, staleAfterMinutes: 15, offlineAfterMinutes: 60 });
  const onlyA = await s.overview(null, f.farmA.id);
  expect(onlyA.map(d => d.name)).toEqual(["A-Sensor"]);
  expect(onlyA[0].id).toBe(deviceA.id);
  const onlyB = await s.overview(null, f.farmB.id);
  expect(onlyB.map(d => d.name)).toEqual(["B-Sensor"]);
  expect(await s.overview(null, null)).toHaveLength(2);
});

it("animal observations isolate farm A from farm B", async () => {
  const f = await twoFarmFixture();
  const intel = new AnimalIntelligenceService(db, f.owner.organizationId, f.owner.userId);
  await intel.ingest({ id: crypto.randomUUID(), penId: f.penA.id, species: "Poultry", observationType: "estimated_count", observedAt: new Date().toISOString(), value: 90, confidence: 0.8, modelVersion: "TEST CONTRACT FIXTURE — no model", source: "import", externalEventId: crypto.randomUUID() });
  await intel.ingest({ id: crypto.randomUUID(), penId: f.penB.id, species: "Goat", observationType: "estimated_count", observedAt: new Date().toISOString(), value: 40, confidence: 0.8, modelVersion: "TEST CONTRACT FIXTURE — no model", source: "import", externalEventId: crypto.randomUUID() });
  const onlyA = await intel.list(null, f.farmA.id);
  expect(onlyA).toHaveLength(1);
  expect(onlyA[0].pen_id).toBe(f.penA.id);
  expect(await intel.list(null, null)).toHaveLength(2);
});

it("an invalid or cross-organization farm id is safely ignored, not trusted", async () => {
  const f = await twoFarmFixture();
  const other = await twoFarmFixture();
  // Malformed id: resolveFarmScope must not throw, and must resolve to "All farms" (null).
  expect(await resolveFarmScope(f.livestock, "not-a-uuid")).toBeNull();
  // A farm that belongs to a different organization must not resolve, even though the uuid is
  // well-formed and genuinely exists in the farms table.
  expect(await resolveFarmScope(f.livestock, other.farmA.id)).toBeNull();
  // A real farm in the caller's own organization resolves correctly.
  const resolved = await resolveFarmScope(f.livestock, f.farmA.id);
  expect(resolved?.id).toBe(f.farmA.id);
  // Defence in depth: even if a service call were made directly with a foreign farm_id (bypassing
  // resolveFarmScope entirely), RLS on the underlying tables means it can only ever match rows
  // that also belong to the caller's own organization -- a foreign id yields zero rows, never a
  // leak of the other organization's data.
  const e = new EconomicsService(db, f.owner.organizationId, f.owner.userId);
  await e.record({ id: crypto.randomUUID(), farmId: f.farmA.id, zoneId: null, penId: null, cycleId: null, kind: "expense", category: "feed", amount: "1.00", currency: "USD", quantity: null, unit: null, description: "Farm A", occurredAt: new Date().toISOString() });
  const forged = await e.overview(null, other.farmA.id);
  expect(forged.records).toHaveLength(0);
  expect(forged.summary.expenses).toBe("0");
});
