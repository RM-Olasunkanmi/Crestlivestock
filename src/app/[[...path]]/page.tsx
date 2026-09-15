import Link from "next/link";
import { notFound } from "next/navigation";
import { ZodError } from "zod";
import { resolveContext } from "../../server/context";
import { database } from "../../server/database";
import { DomainError } from "../../server/livestock";
import { TaskService } from "../../server/tasks";
import { CaptureService } from "../../server/captures";
import { StorageConfigError } from "../../server/capture-storage";
import type { CaptureView } from "../capture-gallery";
import { roleHasCapability } from "../../domain/auth";
import { PenView } from "../pen-view";
import { RecordForm } from "../record-form";
import { SaveNotice } from "../save-notice";
import { OperationsSummary } from "../operations-summary";
import { FarmProfileService } from "../../server/farm-profile";
import { FarmProfileForm } from "../farm-profile-form";
import { resolveSpeciesProfile } from "../../domain/species";
import { Breadcrumb, Empty, Heading, LocationCard, formatDate } from "../view-components";

export const dynamic = "force-dynamic";

async function load<T>(work: Promise<T>): Promise<T> {
  try { return await work; }
  catch (error) {
    if (error instanceof DomainError || error instanceof ZodError) notFound();
    throw error;
  }
}

type PageProps = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<{ saved?: string }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { path = [] } = await params;
  if (path.length !== 0 && (path.length !== 2 || !["farms", "zones", "pens"].includes(path[0]))) notFound();
  const context = await resolveContext();
  const service = context.service;
  const canWriteHierarchy = roleHasCapability(context.role, "hierarchy.write");
  const canWriteEvidence = roleHasCapability(context.role, "evidence.write");
  const saved = (await searchParams).saved === "1";
  const now = new Date().toISOString().slice(0, 19);
  const formProps = { now, requestId: crypto.randomUUID() };
  let content: React.ReactNode;

  if (!path.length) {
    const farms = await service.farms();
    const portfolio = canWriteHierarchy ? await new FarmProfileService(database(),context.membership.organizationId,context.membership.userId).portfolio() : [];
    const summary = await new TaskService(database(), context.membership.organizationId, context.membership.userId).summary();
    const urgentObservations = portfolio.reduce((sum,f)=>sum+Number(f.urgent_observations),0);
    const taskExceptions = portfolio.reduce((sum,f)=>sum+Number(f.task_exceptions),0);
    const needsAttention = [
      summary && summary.overdue>0 ? {label:`${summary.overdue} overdue task${summary.overdue===1?"":"s"}`,href:"/tasks"} : null,
      taskExceptions>0 ? {label:`${taskExceptions} overdue or blocked farm task${taskExceptions===1?"":"s"}`,href:"/tasks"} : null,
      urgentObservations>0 ? {label:`${urgentObservations} urgent observation${urgentObservations===1?"":"s"} in the last 7 days`,href:"/tasks"} : null,
    ].filter((x):x is {label:string;href:string}=>x!==null);
    const totalExpected = portfolio.reduce((sum,f)=>sum+Number(f.expected),0);
    const totalActiveCycles = portfolio.reduce((sum,f)=>sum+Number(f.active_cycles),0);
    const speciesPresent = [...new Set(portfolio.flatMap(f=>[...f.livestock_species,...f.species_present]))];
    content = <>
      <Heading eyebrow="TODAY" title="Your farms"
        detail="Navigate from farm to pen. Population is derived from recorded events; physical counts remain independent evidence." />
      <OperationsSummary membership={context.membership}/>
      {canWriteHierarchy && <p><Link className="button-link" href="/setup">Set up a farm · optional guided setup</Link></p>}
      {canWriteHierarchy && <details><summary>Business tools</summary><p><Link href="/integrations">Connect external field tools</Link> · <Link href="/organizations/members">Manage staff and farm access</Link></p></details>}

      {!!portfolio.length && <section className={`panel dashboard-panel${needsAttention.length?" health-warning":""}`}>
        <h2>Needs attention</h2>
        {needsAttention.length
          ? <ul className="attention-list">{needsAttention.map(item=><li key={item.label}><Link href={item.href}>{item.label} →</Link></li>)}</ul>
          : <p className="hint">Nothing needs attention right now — all tasks are on track and no urgent observations have come in this week.</p>}
      </section>}

      {!!portfolio.length && <section className="panel dashboard-panel">
        <h2>Livestock snapshot</h2>
        <div className="metrics">
          <section className="metric"><h2>Expected animals</h2><strong>{totalExpected}</strong><p>Across {portfolio.length} farm{portfolio.length===1?"":"s"}</p></section>
          <section className="metric"><h2>Active production cycles</h2><strong>{totalActiveCycles}</strong><p>Currently running</p></section>
          <section className="metric"><h2>Species reared</h2><strong>{speciesPresent.length}</strong><p>{speciesPresent.join(" · ")||"Add livestock when ready"}</p></section>
        </div>
      </section>}

      {summary && <section className="panel dashboard-panel">
        <div className="row"><h2>Today</h2><Link className="link-label" href="/tasks">Open tasks →</Link></div>
        <div className="metrics">
          <section className="metric"><h2>Open tasks</h2><strong>{summary.open}</strong><p>Not completed or cancelled</p></section>
          <section className="metric"><h2>Due today</h2><strong>{summary.dueToday}</strong><p>Still open with a due time today</p></section>
          <section className="metric"><h2>Overdue</h2><strong>{summary.overdue}</strong><p>Past due and still open</p></section>
        </div>
        {summary.recentObservations.length > 0 && <div className="dashboard-observations">
          <h3>Recent field observations</h3>
          {summary.recentObservations.map(o => <p key={o.id} className="hint">
            <strong>{o.category.replaceAll("_", " ")}</strong>: {o.note} — {o.author}, {formatDate(o.observed_at)}
          </p>)}
        </div>}
      </section>}

      {!!portfolio.length && <section className="panel dashboard-panel"><h2>Organization portfolio</h2><div className="cards">{portfolio.map(f=><article className="card" key={f.id}><h3><Link href={`/farms/${f.id}`}>{f.name}</Link></h3><p>{[f.locality,f.admin_district,f.admin_region,f.country].filter(Boolean).join(" · ")||"Location can be added later"}</p><p>{[...new Set([...f.livestock_species,...f.species_present])].join(" · ")||"Add livestock when ready"}</p><p>{f.expected} expected animals · {f.active_cycles} active cycles</p><p>{f.task_exceptions} overdue / blocked tasks · {f.urgent_observations} urgent observations in 7 days</p></article>)}</div><small>Expected totals combine species; compare production performance within a species. Urgent observations are not resolved-alert counts.</small></section>}

      <div className={`workspace${canWriteHierarchy ? "" : " single"}`}>
        <section>
          <h2>Farms <span className="muted">{farms.length}</span></h2>
          <div className="cards">{farms.map(farm => <LocationCard key={farm.id}
            href={`/farms/${farm.id}`} code={`${farm.code} · ${farm.status}`} name={farm.name}
            detail={farm.description || "Open farm to view zones"} action="View zones" />)}</div>
          {!farms.length && <Empty>No farms yet. Create the first farm.</Empty>}
        </section>
        {canWriteHierarchy && <section className="panel"><h2>Create farm</h2><RecordForm {...formProps} kind="farm" /></section>}
      </div>
    </>;
  } else if (path[0] === "farms") {
    const { farm, zones } = await load(service.farm(path[1]));
    content = <>
      <Breadcrumb items={[{ href: `/farms/${farm.id}`, name: farm.name }]} />
      <Heading eyebrow={`${farm.code} / FARM`} title={farm.name}
        detail={farm.description || "Zones organize pens within this farm."} />
      <p><Link href={`/farms/${farm.id}/map`}>Operational farm map →</Link></p>
      <p>{[farm.admin_district,farm.admin_region,farm.country].filter(Boolean).join(" · ")} · Manual records are available without sensors. <Link href="/environment">Optional monitoring setup →</Link></p>
      {canWriteHierarchy&&<details className="panel"><summary>Complete or update farm location</summary><FarmProfileForm farmId={farm.id} species={farm.livestock_species} values={{country:farm.country??"",adminRegion:farm.admin_region??"",adminDistrict:farm.admin_district??"",locality:farm.locality??""}}/></details>}
      <div className={`workspace${canWriteHierarchy ? "" : " single"}`}>
        <section>
          <h2>Zones <span className="muted">{zones.length}</span></h2>
          <div className="cards">{zones.map(zone => <LocationCard key={zone.id}
            href={`/zones/${zone.id}`} code={zone.code} name={zone.name} action="View pens" />)}</div>
          {!zones.length && <Empty>No zones yet.</Empty>}
        </section>
        {canWriteHierarchy && <section className="panel"><h2>Create zone</h2>
          <RecordForm {...formProps} kind="zone" parentId={farm.id} /></section>}
      </div>
    </>;
  } else if (path[0] === "zones") {
    const { farm, zone, pens } = await load(service.zone(path[1]));
    // Farms onboarded with a single declared species (docs/PROGRESSIVE_ONBOARDING.md) get
    // species-aware area terminology here; farms with no declared species (e.g. created directly,
    // or genuinely multi-species) keep the generic "pen" term rather than guessing.
    const zoneAreaLabel = farm.livestock_species.length === 1 ? resolveSpeciesProfile(farm.livestock_species[0]).areaLabel : "Pen";
    content = <>
      <Breadcrumb items={[{ href: `/farms/${farm.id}`, name: farm.name }, { href: `/zones/${zone.id}`, name: zone.name }]} />
      <Heading eyebrow={`${zone.code} / ZONE`} title={zone.name}
        detail={`Select a ${zoneAreaLabel.toLowerCase()} to inspect its population ledger and physical counts.`} />
      <div className={`workspace${canWriteHierarchy ? "" : " single"}`}>
        <section>
          <h2>{zoneAreaLabel}s <span className="muted">{pens.length}</span></h2>
          <div className="cards">{pens.map(pen => <LocationCard key={pen.id}
            href={`/pens/${pen.id}`} code={`${pen.code} · ${pen.status}`} name={pen.name}
            detail={`${pen.species} · ${resolveSpeciesProfile(pen.species).areaLabel} · Capacity ${pen.capacity ?? "not set"}`} action={`Open ${resolveSpeciesProfile(pen.species).groupLabel.toLowerCase()} records`} />)}</div>
          {!pens.length && <Empty>No {zoneAreaLabel.toLowerCase()}s yet.</Empty>}
        </section>
        {canWriteHierarchy && <section className="panel"><h2>Create {zoneAreaLabel.toLowerCase()}</h2>
          <RecordForm {...formProps} kind="pen" parentId={zone.id} /></section>}
      </div>
    </>;
  } else {
    const penId = path[1];
    const captureService = new CaptureService(database(), context.membership.organizationId, context.membership.userId);
    const captureRows = await captureService.list(penId).catch(() => []);
    const captures: CaptureView[] = await Promise.all(captureRows.map(async c => {
      try { return { capture_id: c.capture_id, capture_type: c.capture_type, viewpoint: c.viewpoint, notes: c.notes, captured_at: String(c.captured_at), captured_by: c.captured_by, url: await captureService.resolveViewUrl(c.capture_id), urlError: null }; }
      catch (error) { return { capture_id: c.capture_id, capture_type: c.capture_type, viewpoint: c.viewpoint, notes: c.notes, captured_at: String(c.captured_at), captured_by: c.captured_by, url: null, urlError: error instanceof StorageConfigError ? error.message : "Unable to load this photo right now." }; }
    }));
    content = <PenView data={await load(service.pen(penId))} now={now} canWriteEvidence={canWriteEvidence} captures={captures} canUploadCaptures={canWriteEvidence} />;
  }

  return <>
    {saved && <SaveNotice key={formProps.requestId} />}
    {content}
  </>;
}
