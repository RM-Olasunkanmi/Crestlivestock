import { z } from "zod";
import { captureUploadSchema, extensionForContentType } from "../domain/captures";
import { OperationScope } from "./operation-scope";
import { DomainError } from "./livestock";
import { configuredCaptureStorage, type CaptureStorage } from "./capture-storage";
import type { Database } from "./database";
export type Capture = { capture_id: string; organization_id: string; pen_id: string; capture_type: string; file_reference: string; captured_at: Date; captured_by_user_id: string; viewpoint: string; notes: string; created_at: Date };

export class CaptureService extends OperationScope {
  constructor(db: Database, organizationId: string, userId: string, private storageOverride?: CaptureStorage) { super(db, organizationId, userId); }
  private get storage(): CaptureStorage { return this.storageOverride ?? configuredCaptureStorage(); }

  // Object storage write happens outside any DB transaction (it is a network call to an external
  // provider); the pen-scope check before it and the evidence insert after it are each their own
  // short scoped transaction. If the insert fails after a successful storage write for a genuinely
  // new capture id, the orphaned object is cleaned up -- the only case delete() exists for. A
  // retried capture id is handled as an idempotent no-op (same request-ID pattern as
  // SensorService.ingest), never a fresh storage write: object keys are derived deterministically
  // from the capture id, so re-uploading under the same id would silently overwrite -- and, on a
  // failed retry, orphan-delete -- the still-referenced original object.
  async upload(input: unknown, bytes: Buffer): Promise<Capture> {
    const v = captureUploadSchema.parse(input);
    if (bytes.byteLength !== v.byteLength) throw new DomainError("Declared size does not match uploaded bytes");
    const existing = await this.scoped("evidence.write", async tx => {
      if (!(await tx.query("SELECT id FROM pens WHERE id=$1", [v.penId])).length) throw new DomainError("Pen not found in this organization");
      return (await tx.query<Capture>("SELECT * FROM pen_captures WHERE capture_id=$1", [v.id]))[0] ?? null;
    });
    if (existing) {
      const matches = existing.pen_id === v.penId && existing.capture_type === v.captureType && existing.viewpoint === v.viewpoint
        && existing.notes === v.notes && existing.captured_by_user_id === this.userId && new Date(existing.captured_at).toISOString() === v.capturedAt;
      if (!matches) throw new DomainError("Capture request ID already used for different evidence");
      return existing;
    }
    const extension = extensionForContentType[v.contentType];
    const fileReference = await this.storage.upload({ organizationId: this.organizationId, penId: v.penId, captureId: v.id, contentType: v.contentType, extension, bytes });
    try {
      return await this.scoped("evidence.write", async tx => (await tx.query<Capture>(
        "INSERT INTO pen_captures(capture_id,organization_id,pen_id,capture_type,file_reference,captured_at,captured_by_user_id,viewpoint,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
        [v.id, this.organizationId, v.penId, v.captureType, fileReference, v.capturedAt, this.userId, v.viewpoint, v.notes],
      ))[0]);
    } catch (error) {
      await this.storage.delete(fileReference).catch(() => {});
      throw error;
    }
  }

  async list(penId: string): Promise<(Capture & { captured_by: string })[]> {
    z.uuid().parse(penId);
    return this.scoped(null, tx => tx.query<Capture & { captured_by: string }>(
      "SELECT c.*,u.email AS captured_by FROM pen_captures c JOIN users u ON u.id=c.captured_by_user_id WHERE c.pen_id=$1 ORDER BY c.captured_at DESC,c.capture_id LIMIT 100", [penId]));
  }

  // Re-verifies the caller's active membership in the capture's own organization (via `scoped`)
  // before minting a URL -- the capture row lookup is itself the reuse of that same authorization
  // path, never a parallel one, per docs/PEN_CAPTURE_STORAGE.md.
  async resolveViewUrl(captureId: string): Promise<string> {
    z.uuid().parse(captureId);
    const capture = await this.scoped(null, async tx => (await tx.query<Capture>("SELECT * FROM pen_captures WHERE capture_id=$1", [captureId]))[0]);
    if (!capture) throw new DomainError("Capture not found in this organization");
    return this.storage.resolveViewUrl(capture.file_reference);
  }
}
