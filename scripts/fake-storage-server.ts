import { createServer } from "node:http";
// A minimal local stand-in for the Supabase Storage REST API, used only by e2e-server.ts. This is
// NOT a claim that real Supabase Storage works -- see docs/STORAGE_AND_SPATIAL_UI_HANDOFF.md for
// the real hosted verification. Its purpose is narrower: SupabaseCaptureStorage
// (src/server/capture-storage.ts) makes real fetch() calls with a real request shape (method,
// headers, URL structure, JSON response parsing); until now nothing ever actually executed that
// HTTP code path, even against a fake -- captures.test.ts substitutes a whole different in-process
// CaptureStorage implementation instead. This server implements just enough of the real REST
// surface (upload, sign, fetch-by-signed-path, delete) to let e2e exercise the genuine adapter code.
const objects = new Map<string, { contentType: string; bytes: Buffer }>();

export function startFakeStorageServer(port: number) {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    const parts = url.pathname.split("/").filter(Boolean); // storage, v1, object, [sign], bucket, ...key
    (async () => {
      if (req.method === "POST" && parts[0] === "storage" && parts[1] === "v1" && parts[2] === "object" && parts[3] !== "sign") {
        const bucket = parts[3]; const key = parts.slice(4).join("/");
        const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(chunk as Buffer);
        objects.set(`${bucket}/${key}`, { contentType: req.headers["content-type"] ?? "application/octet-stream", bytes: Buffer.concat(chunks) });
        res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ Key: `${bucket}/${key}` }));
        return;
      }
      if (req.method === "POST" && parts[0] === "storage" && parts[1] === "v1" && parts[2] === "object" && parts[3] === "sign") {
        const bucket = parts[4]; const key = parts.slice(5).join("/");
        if (!objects.has(`${bucket}/${key}`)) { res.writeHead(404); res.end("not found"); return; }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ signedURL: `/object/sign/${bucket}/${key}?token=e2e-fake-signed-token` }));
        return;
      }
      if (req.method === "GET" && parts[0] === "storage" && parts[1] === "v1" && parts[2] === "object" && parts[3] === "sign") {
        const bucket = parts[4]; const key = parts.slice(5).join("/");
        const object = objects.get(`${bucket}/${key}`);
        if (!object) { res.writeHead(404); res.end("not found"); return; }
        res.writeHead(200, { "content-type": object.contentType }); res.end(object.bytes);
        return;
      }
      if (req.method === "DELETE" && parts[0] === "storage" && parts[1] === "v1" && parts[2] === "object") {
        const bucket = parts[3]; const key = parts.slice(4).join("/");
        objects.delete(`${bucket}/${key}`);
        res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({}));
        return;
      }
      res.writeHead(404); res.end("not found");
    })().catch(error => { console.error("fake-storage-server error", error); res.writeHead(500); res.end("error"); });
  });
  server.listen(port);
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3101);
  startFakeStorageServer(port);
  console.log(`Fake Supabase Storage server listening on http://127.0.0.1:${port}`);
}
