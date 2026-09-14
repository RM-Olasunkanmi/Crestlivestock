import Link from "next/link";
import { notFound } from "next/navigation";
import { ZodError } from "zod";
import { resolveContext } from "../../../server/context";
import { database } from "../../../server/database";
import { CycleService } from "../../../server/cycles";
import { DomainError } from "../../../server/livestock";
import { roleHasCapability } from "../../../domain/auth";
import { ProductForm } from "../../product-form";
import { transitionCycleAction } from "../../product-actions";
import { Heading,formatDate } from "../../view-components";
export default async function CyclePage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;const {membership:m}=await resolveContext();
  const d=await new CycleService(database(),m.organizationId,m.userId).detail(id).catch(e=>{if(e instanceof DomainError || e instanceof ZodError)notFound();throw e;}); const c=d.cycle;
  return <><Link href="/cycles">← Production cycles</Link><Heading eyebrow={`${c.code} / ${c.status}`} title={c.name} detail={`${c.species} · ${c.production_type}`}/>
    <p><Link href={`/farms/${c.farm_id}`}>Open farm</Link>{c.pen_id && <> · <Link href={`/pens/${c.pen_id}`}>Open pen evidence</Link></>}</p>
    {roleHasCapability(m.role,'economics.write')&&<p><Link href={`/marketplace/new?cycle=${c.id}${c.pen_id?`&pen=${c.pen_id}`:''}`}>Sell from this production cycle →</Link></p>}
    <div className="metrics">{[['Opening population',d.opening],['Closing ledger population',d.closing],['Additions',d.additions],['Mortality',d.mortality],['Removals / sales',d.removals],['Corrections (signed)',d.corrections],['Survival rate',d.survival===null?null:`${d.survival.toFixed(1)}%`],['Duration (days)',d.duration?.toFixed(1)]].map(([name,value])=><section className="metric" key={name}><h2>{name}</h2><strong className="metric-value">{value??'Insufficient data'}</strong></section>)}</div>
    <section className="panel"><h2>Evidence basis</h2><p>Start: {formatDate(c.start_at)} · Planned end: {c.planned_end_at?formatDate(c.planned_end_at):'Not set'}</p><p>{c.notes}</p>
    <p>Opening: {c.opening_evidence?formatDate(c.opening_evidence.capturedAt):'Not activated'}. Closing: {c.closing_evidence?formatDate(c.closing_evidence.capturedAt):'Not closed'}.</p>
    <p>Ledger snapshots are accounting evidence, not physical counts. Each snapshot retains pen IDs, ledger versions and populations; later events cannot alter completed metrics.</p><p>{c.closure_note}</p>
    <details><summary>Exact snapshot references</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify({opening:c.opening_evidence,closing:c.closing_evidence},null,2)}</pre></details></section>
    {roleHasCapability(m.role,'cycle.manage') && ['planned','active'].includes(c.status) && <section className="panel"><h2>{c.status==='planned'?'Activate cycle':'Close cycle'}</h2>
    <p>Activation happens now. Closure captures a fresh ledger snapshot now; explicitly confirm that this is the approved closing basis.</p>
    <ProductForm action={transitionCycleAction} submit="Confirm cycle transition" fields={[{name:'id',type:'hidden',label:'',value:c.id},{name:'status',label:'Next status',options:c.status==='planned'?[{value:'active',label:'Activate'},{value:'cancelled',label:'Cancel'}]:[{value:'completed',label:'Complete using current ledger evidence'},{value:'cancelled',label:'Cancel'}]},{name:'note',label:'Evidence confirmation / cancellation reason',type:'textarea'}]}/></section>}
    <p className="hint">Survival = (opening + additions − mortality) / (opening + additions). Sales remain survivors. Shown only for completed cycles with a positive basis and no correction events. Duration uses actual activation and closure. Active cancellation also freezes its final ledger boundary.</p></>;
}
