import { afterEach, expect, it, vi } from "vitest";

// /api/health must be a pure liveness probe: no import of database/capture-storage should ever be
// touched, and it must succeed even when those dependencies are completely unreachable/misconfigured.
const database = vi.fn(() => { throw new Error("database() must not be called by /api/health"); });
const configuredCaptureStorage = vi.fn(() => { throw new Error("configuredCaptureStorage() must not be called by /api/health"); });
vi.mock("../src/server/database", () => ({ database }));
vi.mock("../src/server/capture-storage", () => ({ configuredCaptureStorage }));

afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); vi.resetModules(); });

it("GET /api/health returns ok without touching the database or storage modules", async () => {
  const { GET } = await import("../src/app/api/health/route");
  const res = await GET();
  expect(res.status).toBe(200);
  await expect(res.json()).resolves.toEqual({ status: "ok" });
  expect(database).not.toHaveBeenCalled();
  expect(configuredCaptureStorage).not.toHaveBeenCalled();
});

it("GET /api/health succeeds even while external dependencies are unavailable", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  const { GET } = await import("../src/app/api/health/route");
  const res = await GET();
  expect(res.status).toBe(200);
  await expect(res.json()).resolves.toEqual({ status: "ok" });
});

it("GET /api/health leaks no configuration or credentials", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://user:supersecret@db.internal:5432/crest");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_totally_real_key");
  const { GET } = await import("../src/app/api/health/route");
  const res = await GET();
  const text = await res.text();
  expect(text).not.toContain("supersecret");
  expect(text).not.toContain("sb_secret_totally_real_key");
  expect(text).not.toContain("db.internal");
  expect(JSON.parse(text)).toEqual({ status: "ok" });
});
