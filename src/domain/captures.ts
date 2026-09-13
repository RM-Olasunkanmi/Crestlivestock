import { z } from "zod";
// First production slice per docs/PEN_CAPTURE_STORAGE.md: photo/panorama only. guided_sequence and
// reconstructed_model stay schema-ready on pen_captures but have no upload pipeline yet.
export const uploadableCaptureTypes = ["photo", "panorama"] as const;
export const allowedContentTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedContentType = typeof allowedContentTypes[number];
export const extensionForContentType: Record<AllowedContentType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
// 15MB: comfortably covers a modern phone photo (typically 2-8MB) without accepting unbounded uploads.
export const maxCaptureBytes = 15 * 1024 * 1024;
export const captureUploadSchema = z.object({
  id: z.uuid(), penId: z.uuid(), captureType: z.enum(uploadableCaptureTypes),
  contentType: z.enum(allowedContentTypes), byteLength: z.number().int().positive().max(maxCaptureBytes),
  capturedAt: z.iso.datetime().refine(v => Date.parse(v) <= Date.now(), "Capture cannot be future dated"),
  viewpoint: z.string().trim().min(1).max(200), notes: z.string().max(2000).default(""),
}).strict();
