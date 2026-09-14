"use client";
/* eslint-disable @next/next/no-img-element -- private, expiring Supabase URLs cannot use Next's persistent image optimizer cache. */
import { useActionState } from "react";
import { uploadCaptureAction, type CaptureFormState } from "./capture-actions";
import { formatDate } from "./view-components";

export type CaptureView = { capture_id: string; capture_type: string; viewpoint: string; notes: string; captured_at: string; captured_by: string; url: string | null; urlError: string | null };

export function CaptureGallery({ penId, captures, canUpload, areaLabel = "Pen" }: { penId: string; captures: CaptureView[]; canUpload: boolean; areaLabel?: string }) {
  const [state, formAction, pending] = useActionState<CaptureFormState, FormData>(uploadCaptureAction, { error: "" });
  return <section className="panel">
    <h2>{areaLabel} photographs</h2>
    <p className="hint">Reference photos captured in the field — not a reconstruction, just evidence of what this {areaLabel.toLowerCase()} looks like.</p>
    {canUpload && <form action={formAction} className="record-form" aria-busy={pending}>
      <input type="hidden" name="penId" value={penId} />
      <label>Photo
        {/* capture="environment" hints the rear/outward camera on phones that support it; browsers
            without camera-capture support fall back to a normal file picker, never a hard failure. */}
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp" capture="environment" required />
      </label>
      <label>Type
        <select name="captureType" defaultValue="photo">
          <option value="photo">Photo</option>
          <option value="panorama">Panorama</option>
        </select>
      </label>
      <label>Viewpoint<input type="text" name="viewpoint" required maxLength={200} placeholder="e.g. From the feeder looking toward the water trough" /></label>
      <label>Notes (optional)<textarea name="notes" maxLength={2000} /></label>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button disabled={pending} type="submit">{pending ? "Uploading…" : "Add photo"}</button>
    </form>}
    <div className="cards">
      {captures.map(c => <article className="evidence" key={c.capture_id}>
        {c.url ? <img src={c.url} alt={c.viewpoint} loading="lazy" style={{ maxWidth: "100%", maxHeight: 220, objectFit: "cover", borderRadius: 8 }} />
          : <p className="hint">{c.urlError ?? "Photo unavailable"}</p>}
        <p><strong>{c.viewpoint}</strong></p>
        {c.notes && <p>{c.notes}</p>}
        <small>{c.capture_type} · Captured {formatDate(c.captured_at)} by {c.captured_by}</small>
      </article>)}
      {!captures.length && <p className="hint">No photographs recorded for this {areaLabel.toLowerCase()} yet.</p>}
    </div>
  </section>;
}
