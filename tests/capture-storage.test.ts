import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, expect, it } from "vitest";
import { SupabaseCaptureStorage } from "../src/server/capture-storage";

// Regression guard for a real bug hit against real hosted Supabase Storage this session: the
// gateway rejects a request carrying only `Authorization: Bearer <key>` with "Invalid Compact JWS"
// when the key is one of Supabase's newer opaque sb_secret_... service-role keys (not a JWT like
// the legacy service_role key was) -- the `apikey` header is what the gateway actually authenticates
// against for that key format. This test asserts both headers are always sent, against a minimal
// local server, not the real provider (see docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md for the real
// hosted verification this regression guard is standing in for on every ordinary test run).
let server: Server;
let receivedHeaders: Record<string, string | string[] | undefined> = {};
const port = 3102;

beforeAll(() => new Promise<void>(resolve => {
  server = createServer((req, res) => {
    receivedHeaders = req.headers;
    if (req.method === "POST" && req.url?.includes("/object/sign/")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ signedURL: "/object/sign/bucket/key?token=fake" }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ Key: "bucket/key" }));
  });
  server.listen(port, resolve);
}));
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));

const storage = () => new SupabaseCaptureStorage(`http://127.0.0.1:${port}`, "sb_secret_test_key", "test-bucket");

it("sends both apikey and Authorization headers on upload", async () => {
  await storage().upload({ organizationId: "org", penId: "pen", captureId: "cap", contentType: "image/jpeg", extension: "jpg", bytes: Buffer.from([1]) });
  expect(receivedHeaders["apikey"]).toBe("sb_secret_test_key");
  expect(receivedHeaders["authorization"]).toBe("Bearer sb_secret_test_key");
});

it("sends both apikey and Authorization headers on resolveViewUrl", async () => {
  await storage().resolveViewUrl("bucket/key");
  expect(receivedHeaders["apikey"]).toBe("sb_secret_test_key");
  expect(receivedHeaders["authorization"]).toBe("Bearer sb_secret_test_key");
});

it("sends both apikey and Authorization headers on delete", async () => {
  await storage().delete("bucket/key");
  expect(receivedHeaders["apikey"]).toBe("sb_secret_test_key");
  expect(receivedHeaders["authorization"]).toBe("Bearer sb_secret_test_key");
});
