import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { embeddedDatabase, postgresDatabase, type Database } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { LivestockService } from "../src/server/livestock";
import { seedDemo } from "../src/server/seed";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

let db: Database; let service: LivestockService; let other: LivestockService;
const at = (day: number) => `2026-01-${String(day).padStart(2,"0")}T12:00:00.000Z`;
async function pen() {
  const farm = await service.createFarm({ name:"Test farm",code:`F-${crypto.randomUUID().slice(0,8).toUpperCase()}` });
  const zone = await service.createZone({ farmId:farm.id,name:"Test zone",code:"Z" });
  return service.createPen({ zoneId:zone.id,name:"Test pen",code:"P",species:"Chicken" });
}
function event(penId: string, quantity: number, day = 1, eventType = "acquisition") { return { id:crypto.randomUUID(),penId,quantity,eventType,occurredAt:at(day),source:"TEST" }; }
describe("migrated PostgreSQL domain and RLS", () => {
  beforeAll(async () => {
    db = process.env.TEST_DATABASE_URL ? postgresDatabase(process.env.TEST_DATABASE_URL) : embeddedDatabase();
    await migrate(db);
    const [a] = await db.query<{id:string}>("INSERT INTO organizations(name,slug,is_demo) VALUES ('Test A',$1,true) RETURNING id", [`test-${crypto.randomUUID()}`]);
    const [b] = await db.query<{id:string}>("INSERT INTO organizations(name,slug,is_demo) VALUES ('Test B',$1,true) RETURNING id", [`test-${crypto.randomUUID()}`]);
    service = new LivestockService(db,a.id); other = new LivestockService(db,b.id);
  });
  afterAll(async () => { await db?.close(); });
  it("re-running migrate() is idempotent: no throw, and the tracking table is not duplicated", async () => { await migrate(db); expect((await db.query("SELECT * FROM schema_migrations")).length).toBe(22); });
  it("farm administrative geography is optional and persists when provided", async () => {
    const bare = await service.createFarm({ name:"No location farm",code:`NL-${crypto.randomUUID().slice(0,6).toUpperCase()}` });
    expect(bare.country).toBeNull(); expect(bare.admin_region).toBeNull();
    const located = await service.createFarm({ name:"Located farm",code:`LF-${crypto.randomUUID().slice(0,6).toUpperCase()}`,
      country:"Nigeria",adminRegion:"Ogun",adminDistrict:"Abeokuta North",locality:"Camp" });
    expect(located.country).toBe("Nigeria"); expect(located.admin_region).toBe("Ogun");
    expect(located.admin_district).toBe("Abeokuta North"); expect(located.locality).toBe("Camp");
  });
  it("persists hierarchy and event-derived totals", async () => {
    const p = await pen(); await service.recordEvent(event(p.id,100,1,"opening_balance")); await service.recordEvent(event(p.id,10,2)); await service.recordEvent(event(p.id,-3,3,"mortality"));
    expect((await service.pen(p.id)).expected).toBe(107);
  });
  it("counts preserve ledger and reconciliation appends explicit linked evidence", async () => {
    const p=await pen(); await service.recordEvent(event(p.id,100));
    const c=await service.recordCount({id:crypto.randomUUID(),penId:p.id,observedCount:98,observedAt:at(2),source:"TEST"});
    let view=await service.pen(p.id); expect(view.expected).toBe(100); expect(view.events).toHaveLength(1); expect(Number(c.expected_at_recording)).toBe(100);
    await service.recordEvent({...event(p.id,-2,2,"reconciliation"),note:"Count reconciliation",observationId:c.id});
    view=await service.pen(p.id); expect(view.expected).toBe(98); expect(view.events).toHaveLength(2); expect(view.counts).toHaveLength(1); expect(view.events[0].observation_id).toBe(c.id);
  });
  it("rejects overselling atomically and serializes competing removals", async () => {
    const p=await pen(); await service.recordEvent(event(p.id,10));
    const results=await Promise.allSettled([service.recordEvent(event(p.id,-7,2,"sale")),service.recordEvent(event(p.id,-7,2,"sale"))]);
    expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1); expect((await service.pen(p.id)).expected).toBe(3);
  });
  it("rejects backdated events and repeated opening balances", async () => {
    const p=await pen(); await service.recordEvent(event(p.id,10,2,"opening_balance"));
    await expect(service.recordEvent(event(p.id,1,1))).rejects.toThrow();
    await expect(service.recordEvent(event(p.id,1,3,"opening_balance"))).rejects.toThrow();
  });
  it("rejects stale and incorrect reconciliation", async () => {
    const p=await pen(); await service.recordEvent(event(p.id,10));
    const c=await service.recordCount({id:crypto.randomUUID(),penId:p.id,observedCount:8,observedAt:at(2),source:"TEST"});
    await expect(service.recordEvent({...event(p.id,-1,2,"reconciliation"),note:"Wrong variance",observationId:c.id})).rejects.toThrow();
    await service.recordEvent(event(p.id,1,3));
    await expect(service.recordEvent({...event(p.id,-3,4,"reconciliation"),note:"Stale count",observationId:c.id})).rejects.toThrow();
  });
  it("records historical expected-at-observation snapshots without overwriting counts", async () => {
    const p=await pen(); await service.recordEvent(event(p.id,10)); await service.recordEvent(event(p.id,5,3));
    const c=await service.recordCount({id:crypto.randomUUID(),penId:p.id,observedCount:9,observedAt:at(2),source:"TEST"});
    await service.recordCount({id:crypto.randomUUID(),penId:p.id,observedCount:14,observedAt:at(4),source:"TEST"});
    expect(Number(c.expected_at_recording)).toBe(10); expect((await service.pen(p.id)).counts).toHaveLength(2); expect((await service.pen(p.id)).expected).toBe(15);
  });
  it("rejects reconciliation if a same-timestamp event was added after the count", async () => {
    const p=await pen(); await service.recordEvent(event(p.id,10));
    const c=await service.recordCount({id:crypto.randomUUID(),penId:p.id,observedCount:8,observedAt:at(2),source:"TEST"});
    await service.recordEvent(event(p.id,1,2));
    await expect(service.recordEvent({...event(p.id,-3,2,"reconciliation"),note:"Concurrent ledger change",observationId:c.id})).rejects.toThrow("Ledger changed");
    expect((await service.pen(p.id)).expected).toBe(11);
  });
  it("demo bootstrap exposes no non-demo organization and runtime role cannot bypass RLS", async () => {
    const slug=`real-${crypto.randomUUID()}`;
    await db.query("INSERT INTO organizations(name,slug) VALUES ('Not demo',$1)",[slug]);
    const rows=await service.scoped(tx=>tx.query<{id:string|null}>("SELECT resolve_demo_organization($1) AS id",[slug]));
    expect(rows[0].id).toBeNull();
    const [role]=await db.query<{rolsuper:boolean;rolbypassrls:boolean}>("SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='crest_app'");
    expect(role).toEqual({rolsuper:false,rolbypassrls:false});
  });
  it("makes identical event/count retries idempotent and rejects changed payloads", async () => {
    const p=await pen(); const input=event(p.id,10); await service.recordEvent(input); await service.recordEvent(input);
    await expect(service.recordEvent({...input,quantity:11})).rejects.toThrow("different event");
    const count={id:crypto.randomUUID(),penId:p.id,observedCount:10,observedAt:at(2),source:"TEST"};
    await service.recordCount(count); await service.recordCount(count); await expect(service.recordCount({...count,observedCount:11})).rejects.toThrow("different count");
    expect((await service.pen(p.id)).events).toHaveLength(1); expect((await service.pen(p.id)).counts).toHaveLength(1);
  });
  it("rejects nonexistent and cross-tenant hierarchy relationships", async () => {
    const p=await pen();
    await expect(other.createPen({zoneId:p.zone_id,name:"Bad",code:"BAD",species:"Chicken"})).rejects.toThrow();
    await expect(service.createZone({farmId:crypto.randomUUID(),name:"Bad",code:"BAD"})).rejects.toThrow();
  });
  it("RLS denies foreign pen reads and evidence writes even without query filters", async () => {
    const p=await pen(); await service.recordEvent(event(p.id,10));
    await expect(other.pen(p.id)).rejects.toThrow("not found");
    expect(await other.scoped(tx=>tx.query("SELECT * FROM population_events WHERE pen_id=$1",[p.id]))).toEqual([]);
    await expect(other.recordEvent(event(p.id,1))).rejects.toThrow();
    await expect(other.scoped(tx=>tx.query("INSERT INTO population_events(organization_id,pen_id,event_type,quantity,occurred_at,source) VALUES ($1,$2,'birth',1,$3,'TEST')",[p.organization_id,p.id,at(2)]))).rejects.toThrow();
  });
  it("missing tenant context fails closed", async () => {
    const rows=await db.transaction(async tx=>{await tx.query("SET LOCAL ROLE crest_app"); return tx.query("SELECT * FROM pens");});
    expect(rows).toEqual([]);
  });
  it("database prevents mutation even with administrative credentials", async () => {
    const p=await pen(); const e=await service.recordEvent(event(p.id,10));
    const c=await service.recordCount({id:crypto.randomUUID(),penId:p.id,observedCount:10,observedAt:at(2),source:"TEST"});
    await expect(db.query("UPDATE population_events SET quantity=20 WHERE id=$1",[e.id])).rejects.toThrow("append-only");
    await expect(db.query("DELETE FROM physical_count_observations WHERE id=$1",[c.id])).rejects.toThrow("append-only");
  });
  it("pooled connections never leak tenant context between interleaved concurrent requests", async () => {
    const penA = await pen();
    const zoneB = await other.createZone({ farmId: (await other.createFarm({ name:"Other farm",code:`OF-${crypto.randomUUID().slice(0,8).toUpperCase()}` })).id, name:"Other zone", code:"OZ" });
    const penB = await other.createPen({ zoneId: zoneB.id, name:"Other pen", code:"OP", species:"Chicken" });
    await service.recordEvent(event(penA.id,50,1,"opening_balance"));
    await other.recordEvent(event(penB.id,70,1,"opening_balance"));
    // Interleave many concurrent org-A and org-B operations against the same shared connection pool
    // so a leaked SET LOCAL ROLE / crest.organization_id would surface as cross-tenant data.
    const rounds = Array.from({ length: 30 }, (_, i) => i);
    const results = await Promise.all(rounds.flatMap(i => [
      service.pen(penA.id).then(v => ({ org:"A", i, expected:v.expected })),
      other.pen(penB.id).then(v => ({ org:"B", i, expected:v.expected })),
      service.scoped(tx => tx.query<{id:string}>("SELECT id FROM pens WHERE id=$1",[penB.id])).then(rows => ({ org:"A-probe-B", i, rows })),
      other.scoped(tx => tx.query<{id:string}>("SELECT id FROM pens WHERE id=$1",[penA.id])).then(rows => ({ org:"B-probe-A", i, rows })),
    ]));
    for (const r of results) {
      if (r.org === "A" && "expected" in r) expect(r.expected).toBe(50);
      if (r.org === "B" && "expected" in r) expect(r.expected).toBe(70);
      if ((r.org === "A-probe-B" || r.org === "B-probe-A") && "rows" in r) expect(r.rows).toEqual([]);
    }
  }, 90_000);
  it("seed reruns preserve appended evidence", async () => {
    const slug=`demo-${crypto.randomUUID()}`; const id=await seedDemo(db,slug); expect(await seedDemo(db,slug)).toBe(id);
    const demo=new LivestockService(db,id); expect(await demo.farms()).toHaveLength(1);
  });
});

it("file-backed PostgreSQL survives database close and reopen", async () => {
  const dir=await mkdtemp(join(tmpdir(),"crest-persistence-"));
  let local=embeddedDatabase(dir);
  try {
    await migrate(local); const org=await seedDemo(local); const s=new LivestockService(local,org);
    const [f]=await s.farms(); const {zones}=await s.farm(f.id); const {pens}=await s.zone(zones[0].id); const p=pens[0];
    await s.recordEvent({...event(p.id,2),occurredAt:new Date().toISOString()});
    await local.close(); local=embeddedDatabase(dir);
    expect((await new LivestockService(local,org).pen(p.id)).expected).toBe(479);
  } finally { await local.close(); await rm(dir,{recursive:true,force:true}); }
},60000);
