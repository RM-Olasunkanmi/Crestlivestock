// Pen capture storage boundary. See docs/PEN_CAPTURE_STORAGE.md for the full design and the
// non-negotiable security requirements this implements: private bucket only, server-derived object
// keys (never a browser-supplied path), short-lived authenticated view URLs, no public sharing.
export interface CaptureStorage {
  // Returns the object key to store as pen_captures.file_reference. The key is generated entirely
  // from server-authorized data (organizationId/penId/captureId), never from caller input.
  upload(input: { organizationId: string; penId: string; captureId: string; contentType: string; extension: string; bytes: Buffer }): Promise<string>;
  // Short-lived, authenticated URL. Callers must already have verified the caller's organization
  // matches the capture's organization before calling this -- it does not repeat that check itself,
  // matching the interface contract in docs/PEN_CAPTURE_STORAGE.md where CaptureService owns
  // authorization and this boundary owns only object storage.
  resolveViewUrl(fileReference: string): Promise<string>;
  // Only for orphan/failed-upload cleanup (DB insert failed after the storage write succeeded) --
  // never exposed as a user-facing "remove this photo" (see Deletion policy in the design doc).
  delete(fileReference: string): Promise<void>;
}

export class StorageConfigError extends Error {}

function objectKey(organizationId: string, penId: string, captureId: string, extension: string): string {
  return `${organizationId}/${penId}/${captureId}.${extension}`;
}

// Supabase Storage REST API (project's Storage server, not a client SDK) via plain fetch -- no
// @supabase/* dependency, matching this repo's existing plain-driver-over-SDK pattern for Postgres.
// The bucket itself must be created private (no public flag) in the Supabase dashboard/API; this
// class never sets or relies on public access.
export class SupabaseCaptureStorage implements CaptureStorage {
  constructor(private readonly baseUrl: string, private readonly serviceRoleKey: string, private readonly bucket: string) {}

  // Both `apikey` and `Authorization: Bearer` are sent on every call. Supabase's newer opaque
  // sb_secret_... service-role keys (replacing the legacy JWT-format service_role key) are not
  // JWTs, and Storage's gateway rejects an Authorization-only request with a JWT-parsing error
  // ("Invalid Compact JWS") when only Authorization is set -- the `apikey` header is what the
  // gateway actually authenticates against for the newer key format. Sending both keeps this
  // working for either key format.
  private get authHeaders(): Record<string, string> {
    return { apikey: this.serviceRoleKey, Authorization: `Bearer ${this.serviceRoleKey}` };
  }

  async upload(input: { organizationId: string; penId: string; captureId: string; contentType: string; extension: string; bytes: Buffer }): Promise<string> {
    const key = objectKey(input.organizationId, input.penId, input.captureId, input.extension);
    const res = await fetch(`${this.baseUrl}/storage/v1/object/${this.bucket}/${key}`, {
      method: "POST",
      headers: { ...this.authHeaders, "Content-Type": input.contentType, "x-upsert": "false" },
      body: new Uint8Array(input.bytes),
    });
    if (!res.ok) throw new Error(`Capture upload failed (${res.status}): ${await res.text()}`);
    return key;
  }

  async resolveViewUrl(fileReference: string): Promise<string> {
    const res = await fetch(`${this.baseUrl}/storage/v1/object/sign/${this.bucket}/${fileReference}`, {
      method: "POST",
      headers: { ...this.authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 300 }),
    });
    if (!res.ok) throw new Error(`Signing capture view URL failed (${res.status}): ${await res.text()}`);
    const { signedURL } = await res.json() as { signedURL: string };
    return `${this.baseUrl}/storage/v1${signedURL}`;
  }

  async delete(fileReference: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/storage/v1/object/${this.bucket}/${fileReference}`, {
      method: "DELETE", headers: this.authHeaders,
    });
    if (!res.ok) throw new Error(`Capture delete failed (${res.status}): ${await res.text()}`);
  }
}

export function configuredCaptureStorage(): CaptureStorage {
  const baseUrl = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY, bucket = process.env.PEN_CAPTURE_BUCKET;
  if (!baseUrl || !key || !bucket) throw new StorageConfigError("Pen capture storage is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and PEN_CAPTURE_BUCKET -- see .env.example and docs/PEN_CAPTURE_STORAGE.md.");
  return new SupabaseCaptureStorage(baseUrl, key, bucket);
}
