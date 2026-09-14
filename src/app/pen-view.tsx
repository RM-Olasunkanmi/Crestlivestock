import type { LivestockService } from "../server/livestock";
import Link from "next/link";
import { RecordForm } from "./record-form";
import { CaptureGallery, type CaptureView } from "./capture-gallery";
import { Breadcrumb, Empty, formatDate, Heading } from "./view-components";
import { resolveSpeciesProfile } from "../domain/species";

type PenViewData = Awaited<ReturnType<LivestockService["pen"]>>;

export function PenView({ data, now, canWriteEvidence = true, captures, canUploadCaptures = true }: { data: PenViewData; now: string; canWriteEvidence?: boolean; captures?: CaptureView[]; canUploadCaptures?: boolean }) {
  const { farm, zone, pen, expected, events, counts } = data;
  const speciesProfile = resolveSpeciesProfile(pen.species);
  const latest = counts[0];
  const variance = latest ? latest.observed_count - Number(latest.expected_at_recording) : undefined;
  const reconciled = latest && events.some(event => event.observation_id === latest.id);
  const unchangedLedger = latest && String(latest.ledger_sequence_at_recording) === String(events[0]?.sequence ?? 0);
  const timelyCount = latest && (!events[0] || new Date(latest.observed_at).getTime() >= new Date(events[0].occurred_at).getTime());
  const canReconcile = latest && latest.observed_count !== expected && !reconciled && unchangedLedger && timelyCount;

  return <>
    <Breadcrumb items={[
      { href: `/farms/${farm.id}`, name: farm.name },
      { href: `/zones/${zone.id}`, name: zone.name },
      { href: `/pens/${pen.id}`, name: pen.name },
    ]} />
    <Heading eyebrow={`${pen.code} / ${speciesProfile.areaLabel.toUpperCase()} INTELLIGENCE`} title={pen.name}
      detail={`${pen.species} (${speciesProfile.groupLabel}) · ${pen.status} · Capacity ${pen.capacity ?? "not set"}`} />
    <p><Link href={`/pens/${pen.id}/location`}>{speciesProfile.areaLabel} layout and sensor locations →</Link></p>
    <p><Link href={`/pens/${pen.id}/animals`}>{speciesProfile.groupLabel} and optional animal register →</Link> · <Link href="/monitoring/observations">Review automated observations</Link></p>
    <p><Link href={`/marketplace/new?pen=${pen.id}`}>Sell from this production area →</Link></p>
    <p><Link href={`/pens/${pen.id}/observations`}>Record health, feed or water observation →</Link></p>

    <div className="metrics">
      <section className="metric">
        <h2>Expected {speciesProfile.groupLabel.toLowerCase()} size</h2><strong data-testid="expected">{expected}</strong>
        <p>Derived from all ledger events</p>
      </section>
      <section className="metric">
        <h2>Latest physical count</h2><strong data-testid="observed">{latest?.observed_count ?? "—"}</strong>
        <p>{latest ? formatDate(latest.observed_at) : "No physical observation recorded"}</p>
      </section>
      <section className="metric">
        <h2>Variance at observation</h2>
        <strong data-testid="variance">{variance === undefined ? "—" : `${variance > 0 ? "+" : ""}${variance}`}</strong>
        <p>{latest ? `Compared with ${latest.expected_at_recording} expected as known when recorded` : "Observed minus historical expected"}</p>
      </section>
    </div>
    <p className="hint">Counts may be older than the current ledger. Variance is an immutable evidence snapshot,
      not a live population total. All times are UTC.</p>

    {canWriteEvidence ? <>
      <div className="forms-grid">
        <section className="panel">
          <h2>Record population event</h2>
          <RecordForm now={now} requestId={crypto.randomUUID()} kind="event" parentId={pen.id} />
        </section>
        <section className="panel">
          <h2>Record physical count</h2>
          <RecordForm now={now} requestId={crypto.randomUUID()} kind="count" parentId={pen.id} />
        </section>
      </div>
      {canReconcile && <details className="panel reconciliation">
        <summary>Reconcile latest physical count with ledger</summary>
        <RecordForm now={now} requestId={crypto.randomUUID()} kind="event" parentId={pen.id}
          reconciliation={{ observationId: latest.id, quantity: latest.observed_count - expected,
            occurredAt: new Date(latest.observed_at).toISOString() }} />
      </details>}
      {latest && !canReconcile && latest.observed_count !== expected && <p className="hint">
        This count cannot be reconciled against the current ledger. Record a fresh count after the latest event
        before reconciling; previously reconciled evidence cannot be reused.
      </p>}
    </> : <p className="hint">Your role does not permit recording events or counts here. Read-only access.</p>}

    <div className="history-grid">
      <section className="panel">
        <h2>Population history</h2><p className="hint">Latest 50 events · Append-only · Signed quantities</p>
        {events.map(event => <article className="evidence" key={event.id}>
          <div className="row"><h3>{event.event_type.replaceAll("_", " ")}</h3>
            <strong>{event.quantity > 0 ? "+" : ""}{event.quantity}</strong></div>
          <p>Occurred {formatDate(event.occurred_at)}</p>
          <p>Recorded {formatDate(event.recorded_at)}</p>
          {event.note && <p>{event.note}</p>}<small>Source: {event.source}</small>
          {event.observation_id && <small>Physical count reference: {event.observation_id}</small>}
        </article>)}
        {!events.length && <Empty>No events. Record an opening balance or acquisition.</Empty>}
      </section>
      <section className="panel">
        <h2>Physical count history</h2><p className="hint">Latest 50 observations · Independent evidence</p>
        {counts.map(count => <article className="evidence" key={count.id}>
          <div className="row"><h3>Physical count</h3><strong>{count.observed_count}</strong></div>
          <p>Observed {formatDate(count.observed_at)}</p>
          <p>Expected then: {count.expected_at_recording} · Variance: {count.observed_count - Number(count.expected_at_recording)}</p>
          <p>Recorded {formatDate(count.recorded_at)}</p>
          {count.note && <p>{count.note}</p>}<small>Source: {count.source}</small>
          <small>Reference: {count.id}</small>
        </article>)}
        {!counts.length && <Empty>No physical counts recorded.</Empty>}
      </section>
    </div>
    {captures !== undefined && <CaptureGallery penId={pen.id} captures={captures} canUpload={canUploadCaptures} areaLabel={speciesProfile.areaLabel} />}
  </>;
}
