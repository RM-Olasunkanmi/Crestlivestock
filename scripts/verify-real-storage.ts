// One-off, real-network verification of Supabase Storage against the actual provisioned bucket --
// not the fake server tests/captures.test.ts uses. Run manually, never in CI (CI must not use
// staging secrets/credentials -- see docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md).
//
// Usage: npx tsx --env-file=.env.staging.local scripts/verify-real-storage.ts
//
// Creates clearly-tagged disposable test organizations/data in staging (same "Test ..." naming
// convention already used elsewhere in this project's staging data). pen_captures rows are
// append-only by design (immutable_evidence trigger) and are never deleted by this script; the
// uploaded storage OBJECTS are cleaned up via CaptureStorage.delete() at the end where possible.
import { postgresDatabase } from "../src/server/database";
import { createAccount, serviceFor } from "../src/server/auth";
import { CaptureService } from "../src/server/captures";
import { configuredCaptureStorage } from "../src/server/capture-storage";

const jpegBytes = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

let passed = 0, failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log(`  PASS  ${name}`); passed++; }
  catch (error) { console.log(`  FAIL  ${name}: ${error instanceof Error ? error.message : String(error)}`); failed++; }
}
function assert(cond: unknown, message: string): asserts cond { if (!cond) throw new Error(message); }

async function main() {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("Set MIGRATION_DATABASE_URL (e.g. via --env-file=.env.staging.local).");
  const db = postgresDatabase(url);
  const storage = configuredCaptureStorage();
  const tag = `verify-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;

  console.log(`Real Supabase Storage verification -- org tag ${tag}`);
  console.log(`Bucket: ${process.env.PEN_CAPTURE_BUCKET}, project: ${new URL(process.env.SUPABASE_URL!).hostname}`);

  const ownerA = await createAccount(`${tag}-a@example.test`, "verify-storage-password-1", `Storage Verify A ${tag}`, `sva-${tag}`, db);
  const livestockA = serviceFor({ ...ownerA, role: "owner" }, db);
  const farmA = await livestockA.createFarm({ name: "Farm A", code: "FA" });
  const zoneA = await livestockA.createZone({ name: "Zone A", code: "ZA", farmId: farmA.id });
  const penA = await livestockA.createPen({ name: "Pen A", code: "PA", zoneId: zoneA.id, species: "Goat" });
  const capturesA = new CaptureService(db, ownerA.organizationId, ownerA.userId);

  const ownerB = await createAccount(`${tag}-b@example.test`, "verify-storage-password-2", `Storage Verify B ${tag}`, `svb-${tag}`, db);
  const capturesB = new CaptureService(db, ownerB.organizationId, ownerB.userId);

  let uploadedFileReference = "";
  let signedUrl = "";

  await check("upload a real JPEG to the real bucket", async () => {
    const capture = await capturesA.upload(
      { id: crypto.randomUUID(), penId: penA.id, captureType: "photo", contentType: "image/jpeg", byteLength: jpegBytes.byteLength, capturedAt: new Date().toISOString(), viewpoint: "North fence line", notes: "real-storage-verification" },
      jpegBytes,
    );
    uploadedFileReference = capture.file_reference;
    assert(capture.file_reference === `${ownerA.organizationId}/${penA.id}/${capture.capture_id}.jpg`, "unexpected object key shape");
  });

  await check("pen_captures metadata row exists", async () => {
    const listed = await capturesA.list(penA.id);
    assert(listed.some(c => c.file_reference === uploadedFileReference), "uploaded capture not found in listing");
  });

  await check("authorized signed URL is generated and image is retrievable", async () => {
    const captures = await capturesA.list(penA.id);
    const captureId = captures.find(c => c.file_reference === uploadedFileReference)!.capture_id;
    signedUrl = await capturesA.resolveViewUrl(captureId);
    assert(signedUrl.includes("token="), "signed URL missing expected token parameter");
    const res = await fetch(signedUrl);
    assert(res.ok, `signed URL fetch failed: ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    assert(bytes.equals(jpegBytes), "retrieved bytes do not match uploaded bytes");
  });

  await check("unsigned direct object URL is denied (private bucket)", async () => {
    const unsignedUrl = `${process.env.SUPABASE_URL}/storage/v1/object/${process.env.PEN_CAPTURE_BUCKET}/${uploadedFileReference}`;
    const res = await fetch(unsignedUrl);
    assert(!res.ok, `expected unsigned fetch to be denied, got ${res.status}`);
  });

  await check("cross-tenant: organization B cannot resolve a view URL for organization A's capture", async () => {
    const captures = await capturesA.list(penA.id);
    const captureId = captures.find(c => c.file_reference === uploadedFileReference)!.capture_id;
    let denied = false;
    try { await capturesB.resolveViewUrl(captureId); } catch { denied = true; }
    assert(denied, "expected cross-tenant resolveViewUrl to throw");
  });

  await check("forged pen id is rejected before any storage call", async () => {
    let denied = false;
    try {
      await capturesA.upload(
        { id: crypto.randomUUID(), penId: crypto.randomUUID(), captureType: "photo", contentType: "image/jpeg", byteLength: jpegBytes.byteLength, capturedAt: new Date().toISOString(), viewpoint: "x", notes: "" },
        jpegBytes,
      );
    } catch { denied = true; }
    assert(denied, "expected forged pen id upload to be rejected");
  });

  await check("cross-tenant pen id is rejected", async () => {
    let denied = false;
    try {
      await capturesB.upload(
        { id: crypto.randomUUID(), penId: penA.id, captureType: "photo", contentType: "image/jpeg", byteLength: jpegBytes.byteLength, capturedAt: new Date().toISOString(), viewpoint: "x", notes: "" },
        jpegBytes,
      );
    } catch { denied = true; }
    assert(denied, "expected cross-tenant pen upload to be rejected");
  });

  await check("duplicate request id is idempotent (same payload)", async () => {
    const id = crypto.randomUUID();
    const input = { id, penId: penA.id, captureType: "photo" as const, contentType: "image/jpeg" as const, byteLength: jpegBytes.byteLength, capturedAt: new Date().toISOString(), viewpoint: "Idempotency check", notes: "" };
    const first = await capturesA.upload(input, jpegBytes);
    const second = await capturesA.upload(input, jpegBytes);
    assert(first.capture_id === second.capture_id && first.file_reference === second.file_reference, "idempotent retry did not return the same capture");
  });

  await check("duplicate request id with different payload is rejected", async () => {
    const id = crypto.randomUUID();
    const input = { id, penId: penA.id, captureType: "photo" as const, contentType: "image/jpeg" as const, byteLength: jpegBytes.byteLength, capturedAt: new Date().toISOString(), viewpoint: "Original viewpoint", notes: "" };
    await capturesA.upload(input, jpegBytes);
    let denied = false;
    try { await capturesA.upload({ ...input, viewpoint: "Different viewpoint" }, jpegBytes); } catch { denied = true; }
    assert(denied, "expected changed-payload retry with same id to be rejected");
  });

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (uploadedFileReference) {
    await storage.delete(uploadedFileReference).catch(e => console.log(`(cleanup) could not delete ${uploadedFileReference}: ${e}`));
    console.log(`(cleanup) deleted storage object ${uploadedFileReference}. pen_captures rows are append-only and were left in place as disposable tagged test data (org tag ${tag}).`);
  }
  await db.close();
  if (failed > 0) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
