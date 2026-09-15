import { afterEach, expect, it, vi } from "vitest";

const secretUrl = "postgresql://user:supersecret@db.internal:5432/crest";

function mockDatabase(behavior: "ok" | "pending" | "down") {
  return vi.fn(() => ({
    transaction: async (fn: (tx: { query: (sql: string) => Promise<unknown> }) => Promise<unknown>) => {
      if (behavior === "down") throw new Error(`connection to ${secretUrl} failed: password authentication failed`);
      return fn({
        query: async (sql: string) => {
          if (sql.includes("count(*)")) return [{ count: behavior === "pending" ? "0" : "999" }];
          return [];
        },
      });
    },
  }));
}

vi.mock("node:fs/promises", () => ({ readdir: async () => ["001_init.sql", "002_more.sql"] }));

afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); vi.resetModules(); vi.doUnmock("../src/server/database"); vi.doUnmock("../src/server/capture-storage"); });

it("GET /api/readiness reports ok when database, migrations, and storage are all healthy", async () => {
  vi.doMock("../src/server/database", () => ({ database: mockDatabase("ok") }));
  vi.doMock("../src/server/capture-storage", () => ({ configuredCaptureStorage: () => ({}) }));
  const { GET } = await import("../src/app/api/readiness/route");
  const res = await GET();
  expect(res.status).toBe(200);
  await expect(res.json()).resolves.toEqual({ status: "ok", db: "ok", migrations: "current", storage: "configured" });
});

it("GET /api/readiness reports degraded (503) when migrations are pending", async () => {
  vi.doMock("../src/server/database", () => ({ database: mockDatabase("pending") }));
  vi.doMock("../src/server/capture-storage", () => ({ configuredCaptureStorage: () => ({}) }));
  const { GET } = await import("../src/app/api/readiness/route");
  const res = await GET();
  expect(res.status).toBe(503);
  await expect(res.json()).resolves.toEqual({ status: "degraded", db: "ok", migrations: "pending", storage: "configured" });
});

it("GET /api/readiness reports unavailable/unknown when the database is unreachable, without leaking connection details", async () => {
  vi.doMock("../src/server/database", () => ({ database: mockDatabase("down") }));
  vi.doMock("../src/server/capture-storage", () => ({ configuredCaptureStorage: () => { throw new Error(`missing SUPABASE_SERVICE_ROLE_KEY for bucket pen-captures`); } }));
  const { GET } = await import("../src/app/api/readiness/route");
  const res = await GET();
  expect(res.status).toBe(503);
  const text = await res.text();
  expect(text).not.toContain("supersecret");
  expect(text).not.toContain("db.internal");
  expect(text).not.toContain("pen-captures");
  expect(JSON.parse(text)).toEqual({ status: "degraded", db: "unavailable", migrations: "unknown", storage: "unconfigured" });
});
