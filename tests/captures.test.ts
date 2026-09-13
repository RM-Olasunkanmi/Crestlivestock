import { beforeAll, afterAll, it, expect } from "vitest";
import { embeddedDatabase, postgresDatabase, type Database } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { createAccount, serviceFor } from "../src/server/auth";
import { CaptureService } from "../src/server/captures";
import type { CaptureStorage } from "../src/server/capture-storage";
import { captureUploadSchema, maxCaptureBytes } from "../src/domain/captures";

let db: Database;
beforeAll(async () => { db = process.env.TEST_DATABASE_URL ? postgresDatabase(process.env.TEST_DATABASE_URL) : embeddedDatabase(); await migrate(db); });
afterAll(async () => { await db.close(); });

// In-memory fake standing in for Supabase Storage -- proves CaptureService's authorization,
// key-derivation and orphan-cleanup behaviour without a real provider. See docs/PEN_CAPTURE_STORAGE.md:
// the real SupabaseCaptureStorage implementation is exercised separately (unverified without a
// provisioned bucket/service-role key -- see the spatial infrastructure handoff doc).
function fakeStorage() {
  const objects = new Map<string, Buffer>();
  const deleted: string[] = [];
  const storage: CaptureStorage = {
    async upload({ organizationId, penId, captureId, extension, bytes }) {
      const key = `${organizationId}/${penId}/${captureId}.${extension}`;
      objects.set(key, bytes);
      return key;
    },
    async resolveViewUrl(fileReference) { return `https://fake.storage.test/${fileReference}?signed=1`; },
    async delete(fileReference) { objects.delete(fileReference); deleted.push(fileReference); },
  };
  return { storage, objects, deleted };
}

async function fixture() {
  const key = crypto.randomUUID();
  const owner = await createAccount(`${key}@example.test`, "strong-test-password", "Captures", `cap-${key}`, db);
  const livestock = serviceFor({ ...owner, role: "owner" }, db);
  const farm = await livestock.createFarm({ name: "Farm", code: "F" });
  const zone = await livestock.createZone({ name: "Zone", code: "Z", farmId: farm.id });
  const pen = await livestock.createPen({ name: "Pen", code: "P", zoneId: zone.id, species: "Goat" });
  return { owner, pen };
}

const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
function uploadInput(penId: string, overrides: Partial<Record<string, unknown>> = {}) {
  return { id: crypto.randomUUID(), penId, captureType: "photo", contentType: "image/jpeg", byteLength: jpegBytes.byteLength, capturedAt: new Date().toISOString(), viewpoint: "North fence line", notes: "", ...overrides };
}

it("uploads a capture, lists it, and mints a view URL only for the owning organization", async () => {
  const f = await fixture(); const { storage, objects } = fakeStorage();
  const captures = new CaptureService(db, f.owner.organizationId, f.owner.userId, storage);
  const capture = await captures.upload(uploadInput(f.pen.id), jpegBytes);
  expect(capture.file_reference).toBe(`${f.owner.organizationId}/${f.pen.id}/${capture.capture_id}.jpg`);
  expect(objects.has(capture.file_reference)).toBe(true);

  const listed = await captures.list(f.pen.id);
  expect(listed).toHaveLength(1); expect(listed[0].viewpoint).toBe("North fence line");

  const url = await captures.resolveViewUrl(capture.capture_id);
  expect(url).toContain(capture.file_reference);

  const other = await fixture();
  const otherCaptures = new CaptureService(db, other.owner.organizationId, other.owner.userId, storage);
  await expect(otherCaptures.resolveViewUrl(capture.capture_id)).rejects.toThrow();
  expect(await otherCaptures.list(f.pen.id)).toEqual([]);
});

it("rejects a pen from another organization", async () => {
  const f = await fixture(); const other = await fixture(); const { storage } = fakeStorage();
  const captures = new CaptureService(db, f.owner.organizationId, f.owner.userId, storage);
  await expect(captures.upload(uploadInput(other.pen.id), jpegBytes)).rejects.toThrow();
});

it("rejects a byte length that does not match the declared size", async () => {
  const f = await fixture(); const { storage } = fakeStorage();
  const captures = new CaptureService(db, f.owner.organizationId, f.owner.userId, storage);
  await expect(captures.upload(uploadInput(f.pen.id, { byteLength: 999 }), jpegBytes)).rejects.toThrow();
});

it("treats a retried capture id with identical content as an idempotent no-op, never re-writing storage", async () => {
  const f = await fixture(); const { storage, objects, deleted } = fakeStorage();
  const captures = new CaptureService(db, f.owner.organizationId, f.owner.userId, storage);
  const input = uploadInput(f.pen.id);
  const first = await captures.upload(input, jpegBytes);
  const retried = await captures.upload(input, jpegBytes);
  expect(retried).toEqual(first);
  expect(objects.size).toBe(1); expect(deleted).toHaveLength(0);
});

it("rejects a retried capture id whose content no longer matches the original evidence", async () => {
  const f = await fixture(); const { storage, objects, deleted } = fakeStorage();
  const captures = new CaptureService(db, f.owner.organizationId, f.owner.userId, storage);
  const input = uploadInput(f.pen.id);
  await captures.upload(input, jpegBytes);
  // The mismatch is caught before any storage call -- the original object is never touched.
  await expect(captures.upload({ ...input, viewpoint: "Different viewpoint" }, jpegBytes)).rejects.toThrow();
  expect(objects.size).toBe(1); expect(deleted).toHaveLength(0);
});

it("rejects a path-traversal-shaped penId before it ever reaches storage", async () => {
  const f = await fixture(); const { storage, objects } = fakeStorage();
  const captures = new CaptureService(db, f.owner.organizationId, f.owner.userId, storage);
  await expect(captures.upload(uploadInput("../../../etc/passwd"), jpegBytes)).rejects.toThrow();
  expect(objects.size).toBe(0);
});

it("domain schema allowlists content types, caps file size, and rejects future-dated captures", () => {
  const base = { id: crypto.randomUUID(), penId: crypto.randomUUID(), captureType: "photo" as const, byteLength: 100, capturedAt: new Date().toISOString(), viewpoint: "x", notes: "" };
  expect(() => captureUploadSchema.parse({ ...base, contentType: "image/gif" })).toThrow();
  expect(() => captureUploadSchema.parse({ ...base, contentType: "text/html" })).toThrow();
  expect(() => captureUploadSchema.parse({ ...base, contentType: "image/jpeg", byteLength: maxCaptureBytes + 1 })).toThrow();
  expect(() => captureUploadSchema.parse({ ...base, contentType: "image/jpeg", capturedAt: new Date(Date.now() + 60000).toISOString() })).toThrow();
  expect(() => captureUploadSchema.parse({ ...base, contentType: "image/jpeg" })).not.toThrow();
});
