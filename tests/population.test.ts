import { describe, expect, it } from "vitest";
import { countSchema, eventSchema, expectedPopulation, type LedgerEntry } from "../src/domain/population";
const entry = (event_type: LedgerEntry["event_type"], quantity: number): LedgerEntry => ({ event_type, quantity, occurred_at: "2026-01-01T00:00:00Z" });
describe("population domain", () => {
  it("starts empty at zero", () => expect(expectedPopulation([])).toBe(0));
  it("derives opening balance", () => expect(expectedPopulation([entry("opening_balance", 100)])).toBe(100));
  it("adds acquisitions and births, removes mortality, sales and slaughter", () => expect(expectedPopulation([entry("opening_balance",100),entry("acquisition",20),entry("birth",5),entry("mortality",-2),entry("sale",-10),entry("slaughter",-3)])).toBe(110));
  it("rejects a negative intermediate result even if later restored", () => expect(() => expectedPopulation([entry("mortality",-1),entry("acquisition",5)])).toThrow());
  it("rejects a later opening", () => expect(() => expectedPopulation([entry("acquisition",1),entry("opening_balance",5)])).toThrow());
  it("rejects wrong signs", () => expect(() => expectedPopulation([entry("mortality",1)])).toThrow());
  it("requires correction reason and reference", () => expect(eventSchema.safeParse({ id: crypto.randomUUID(),penId:crypto.randomUUID(),eventType:"reconciliation",quantity:-1,occurredAt:"2026-01-01T00:00:00Z",source:"test" }).success).toBe(false));
  it("does not parse numeric prefixes or negative physical counts", () => {
    for (const observedCount of ["12abc", -1, 1.5]) expect(countSchema.safeParse({ id: crypto.randomUUID(), penId:crypto.randomUUID(), observedCount, observedAt:"2026-01-01T00:00:00Z", source:"test" }).success).toBe(false);
  });
  it("rejects future timestamps", () => expect(eventSchema.safeParse({ id:crypto.randomUUID(),penId:crypto.randomUUID(),eventType:"birth",quantity:1,occurredAt:"2999-01-01T00:00:00Z",source:"test" }).success).toBe(false));
});
