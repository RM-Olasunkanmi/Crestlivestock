import { describe, expect, test } from "vitest";
import { nigerianStates, lgasByState, lgasForState, regionsForCountry } from "../src/domain/administrative-geography";

describe("Nigeria administrative geography reference data", () => {
  test("every state has at least one LGA and no unexpected state keys exist", () => {
    const stateSet = new Set(nigerianStates);
    for (const key of Object.keys(lgasByState)) expect(stateSet.has(key)).toBe(true);
    for (const state of nigerianStates) expect(lgasByState[state]?.length).toBeGreaterThan(0);
  });

  test("the total LGA count across all states is exactly 774", () => {
    const total = Object.values(lgasByState).reduce((sum, list) => sum + list.length, 0);
    expect(total).toBe(774);
  });

  test("lgasForState returns the right list for a known state and an empty list for the unknown", () => {
    expect(lgasForState("Lagos")).toContain("Epe");
    expect(lgasForState("Not A State")).toEqual([]);
  });

  test("no duplicate LGA names within a single state", () => {
    for (const [state, list] of Object.entries(lgasByState)) {
      expect(new Set(list).size, `${state} has a duplicate LGA name`).toBe(list.length);
    }
  });

  test("regionsForCountry still returns the Nigerian states list and an empty list for other countries", () => {
    expect(regionsForCountry("NG")).toEqual(nigerianStates);
    expect(regionsForCountry("GH")).toEqual([]);
  });
});
