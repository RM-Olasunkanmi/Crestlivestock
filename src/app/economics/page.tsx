import Link from "next/link";
import { resolveContext } from "../../server/context";
import { database } from "../../server/database";
import { EconomicsService } from "../../server/economics";
import { CycleService } from "../../server/cycles";
import { TaskService } from "../../server/tasks";
import { roleHasCapability } from "../../domain/auth";
import { currencies,expenseCategories,revenueCategories } from "../../domain/economics";
import { ProductForm } from "../product-form";
import { recordEconomicsAction,reverseEconomicsAction } from "../product-actions";
import { Empty,Heading,formatDate } from "../view-components";
export const dynamic='force-dynamic';
export default async function EconomicsPage({searchParams}:{searchParams:Promise<{cycle?:string}>}){
 const {membership:m}=await resolveContext();if(!roleHasCapability(m.role,'economics.read'))return <Empty>Financial records require owner or manager permission.</Empty>;
 const {cycle}=await searchParams;const service=new EconomicsService(database(),m.organizationId,m.userId);const d=await service.overview(cycle||null);
 const cycles=await new CycleService(database(),m.organizationId,m.userId).list();const options=await new TaskService(database(),m.organizationId,m.userId).options();
 return <><Heading eyebrow="ECONOMICS" title="Economic ledger" detail="Auditable expenses and revenue. Corrections are explicit reversals followed by new entries. Amounts use exact decimal arithmetic."/>
 <form className="inline-form"><label>Cycle summary<select name="cycle" defaultValue={cycle??''}><option value="">All cycles and unallocated entries</option>{cycles.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button>Filter</button></form>
 <div className="metrics">{[['Expenses',d.summary.expenses],['Revenue',d.summary.revenue],['Gross margin',d.summary.margin]].map(([label,value])=><section className="metric" key={label}><h2>{label}</h2><strong className="metric-value">{d.summary.currency??''} {value}</strong><p>All recorded dates{cycle?' · selected cycle':''}</p></section>)}</div>
 <p>Feed-cost share: {d.summary.feed_share===null?'Insufficient data':`${Number(d.summary.feed_share).toFixed(1)}%`}. Cost per animal: Insufficient data (no approved allocation denominator).</p>
 <div className="workspace"><section><h2>Latest 50 entries</h2>{!d.records.length && <Empty>No financial entries yet.</Empty>}{d.records.map(r=><article className="card" key={r.id}><h3>{r.reverses_id?'Reversal · ':''}{r.kind} · {r.currency} {r.amount}</h3><p>{r.category} · {formatDate(r.occurred_at)}</p><p>{r.description}</p>{r.cycle_id && <Link href={`/cycles/${r.cycle_id}`}>Open cycle</Link>}{!r.reverses_id && <details><summary>Reverse this entry</summary><ProductForm action={reverseEconomicsAction} submit="Record full reversal" fields={[{name:'id',label:'',type:'hidden',value:crypto.randomUUID()},{name:'recordId',label:'',type:'hidden',value:r.id},{name:'reason',label:'Correction reason',required:true,type:'textarea'}]}/></details>}</article>)}
 <h2>Net totals by category</h2>{d.categories.map(c=><p key={`${c.kind}-${c.category}`}>{c.kind} / {c.category}: {d.summary.currency} {c.amount}</p>)}</section>
 <section className="panel"><h2>Record expense or revenue</h2><p>The first entry sets this organization’s ledger currency. Currency conversion is not supported.</p><ProductForm key={crypto.randomUUID()} action={recordEconomicsAction} submit="Record economic entry" locations={options} fields={[
 {name:'id',label:'',type:'hidden',value:crypto.randomUUID()},{name:'kind',label:'Kind',options:[{value:'expense',label:'Expense'},{value:'revenue',label:'Revenue'}]},
 {name:'category',label:'Category',required:true,options:[...new Set([...expenseCategories,...revenueCategories])].map(c=>({value:c,label:c.replaceAll('_',' ')}))},
 {name:'cycleId',label:'Cycle allocation (optional)',options:[{value:'',label:'Unallocated'},...cycles.map(c=>({value:c.id,label:`${c.code} · ${c.name}`}))]},
 {name:'amount',label:'Amount (positive decimal)',required:true},{name:'currency',label:'Currency',value:d.summary.currency??'USD',options:currencies.map(c=>({value:c,label:c}))},
 {name:'quantity',label:'Quantity (optional)'},{name:'unit',label:'Quantity unit (if quantity supplied)'},{name:'description',label:'Description / reference',type:'textarea',required:true,maxLength:2000},
 {name:'occurredAt',label:'Occurred at (UTC)',type:'datetime-local',step:'1',required:true,value:new Date().toISOString().slice(0,19)}]}/></section></div></>;
}
