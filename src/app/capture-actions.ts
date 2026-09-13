"use server";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { resolveContext } from "../server/context";
import { database } from "../server/database";
import { CaptureService } from "../server/captures";
import { AuthorizationError, DomainError } from "../server/livestock";
import { StorageConfigError } from "../server/capture-storage";
import { allowedContentTypes, maxCaptureBytes } from "../domain/captures";
import { logActionFailure, logEvent } from "../server/observability";

export type CaptureFormState = { error: string };

function describe(error: unknown): string {
  if (error instanceof StorageConfigError) return error.message;
  if (error instanceof ZodError) return error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ");
  if (error instanceof AuthorizationError) return error.message;
  if (error instanceof DomainError) return error.message;
  const requestId = logActionFailure("capture-upload", error);
  return `Unable to upload (ref: ${requestId}). Your capture was not saved. Retry using this form.`;
}

export async function uploadCaptureAction(_state: CaptureFormState, data: FormData): Promise<CaptureFormState> {
  const penId = String(data.get("penId") ?? "");
  const file = data.get("file");
  const captureType = String(data.get("captureType") ?? "photo");
  const viewpoint = String(data.get("viewpoint") ?? "");
  const notes = String(data.get("notes") ?? "");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo to upload." };
  if (!(allowedContentTypes as readonly string[]).includes(file.type)) return { error: `Unsupported file type "${file.type}". Use JPEG, PNG or WebP.` };
  if (file.size > maxCaptureBytes) return { error: `File is too large (${Math.round(file.size / 1024 / 1024)}MB). Maximum is ${Math.round(maxCaptureBytes / 1024 / 1024)}MB.` };
  const startedAt = Date.now();
  try {
    const { membership } = await resolveContext();
    const captures = new CaptureService(database(), membership.organizationId, membership.userId);
    const bytes = Buffer.from(await file.arrayBuffer());
    await captures.upload({
      id: crypto.randomUUID(), penId, captureType, contentType: file.type, byteLength: bytes.byteLength,
      capturedAt: new Date().toISOString(), viewpoint, notes,
    }, bytes);
    logEvent("capture_upload", { outcome: "success", penId, byteLength: bytes.byteLength, durationMs: Date.now() - startedAt });
  } catch (error) {
    logEvent("capture_upload", { outcome: "failure", penId, durationMs: Date.now() - startedAt });
    return { error: describe(error) };
  }
  revalidatePath(`/pens/${penId}`);
  return { error: "" };
}
