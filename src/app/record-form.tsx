"use client";

import { useActionState } from "react";
import { saveRecord } from "./actions";
import { FarmLocationFields } from "./farm-location-fields";
import { speciesProfiles } from "../domain/species";

type Props = {
  kind: "farm" | "zone" | "pen" | "event" | "count";
  parentId?: string;
  requestId: string;
  now: string;
  reconciliation?: { observationId: string; quantity: number; occurredAt: string };
};

export function RecordForm({ kind, parentId = "", requestId, now, reconciliation }: Props) {
  const [state, action, pending] = useActionState(
    saveRecord.bind(null, kind, parentId), { error: "" },
  );
  const evidence = kind === "event" || kind === "count";
  const v = state.values ?? {};

  return (
    <form key={state.attempt ?? 0} action={action} className="record-form">
      <input type="hidden" name="id" value={requestId} />
      {!evidence && <>
        <label>Name<input name="name" defaultValue={v.name} required maxLength={120} /></label>
        <label htmlFor={`${requestId}-code`}>Code</label>
        <input id={`${requestId}-code`} aria-describedby={`${requestId}-code-help`}
          name="code" defaultValue={v.code} required pattern="[A-Z0-9_\-]{1,32}" maxLength={32} placeholder="PEN-A3" />
        <small id={`${requestId}-code-help`}>Uppercase letters, numbers, hyphens or underscores.</small>
        {kind !== "pen" && <label>Description<textarea name="description" defaultValue={v.description} maxLength={2000} /></label>}
        {kind === "farm" && <FarmLocationFields values={v}/>}
        {kind === "pen" && <>
          <label>Species<input name="species" list={`${requestId}-species`} defaultValue={v.species} required maxLength={80} placeholder="Goat, chicken, cattle…" /></label>
          <datalist id={`${requestId}-species`}>{speciesProfiles.map(p=><option key={p.key} value={p.key}>{p.label}</option>)}</datalist>
          <label>Capacity (optional)<input name="capacity" defaultValue={v.capacity} type="number" min={1} max={2147483647} step={1} /></label>
        </>}
      </>}

      {kind === "event" && !reconciliation && <>
        <label>Event type
          <select name="eventType" defaultValue={v.eventType ?? "acquisition"}>
            <option value="opening_balance">Opening balance</option>
            <option value="acquisition">Acquisition</option>
            <option value="birth">Birth</option>
            <option value="mortality">Mortality</option>
            <option value="sale">Sale</option>
            <option value="slaughter">Slaughter</option>
            <option value="adjustment">Adjustment (reason required)</option>
          </select>
        </label>
        <label>Signed quantity
          <input name="quantity" defaultValue={v.quantity} type="number" required step={1} min={-2147483647} max={2147483647} />
          <small>Positive for additions; negative for removals. Zero is not an event.</small>
        </label>
        <label>Occurred at (UTC)
          <input name="occurredAt" type="datetime-local" step={1} required defaultValue={v.occurredAt ?? now} />
          <small>Must be at or after the latest ledger event, and not in the future.</small>
        </label>
      </>}

      {reconciliation && <>
        <input name="eventType" type="hidden" value="reconciliation" />
        <input name="observationId" type="hidden" value={reconciliation.observationId} />
        <input name="quantity" type="hidden" value={reconciliation.quantity} />
        <input name="occurredAt" type="hidden" value={reconciliation.occurredAt} />
        <p>This will append a <strong>{reconciliation.quantity > 0 ? "+" : ""}{reconciliation.quantity}</strong> reconciliation
          event linked to the latest physical count. Original evidence is retained.</p>
      </>}

      {kind === "count" && <>
        <label>Observed count<input name="observedCount" defaultValue={v.observedCount} type="number" required min={0} max={2147483647} step={1} /></label>
        <label>Observed at (UTC)<input name="observedAt" type="datetime-local" step={1} required defaultValue={v.observedAt ?? now} /></label>
        <p className="hint">A count records evidence. It does not change expected population.</p>
      </>}

      {evidence && <>
        <label>{reconciliation ? "Reconciliation reason" : "Note / correction reason"}
          <textarea name="note" defaultValue={v.note} required={Boolean(reconciliation)} maxLength={2000} />
        </label>
        <label>Source / reference<input name="source" required maxLength={200} defaultValue={v.source ?? "Manual entry"} /></label>
      </>}
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button type="submit" disabled={pending}>
        {pending ? "Saving…" : reconciliation ? "Confirm reconciliation"
          : `Save ${kind === "event" ? "population event" : kind === "count" ? "physical count" : kind === "pen" ? "area" : kind}`}
      </button>
    </form>
  );
}
