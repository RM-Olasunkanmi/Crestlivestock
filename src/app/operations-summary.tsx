import Link from 'next/link';
import type { Membership } from '../server/auth';
import { database } from '../server/database';
import { DashboardService } from '../server/dashboard';
import { EconomicsService } from '../server/economics';
import { SensorService } from '../server/sensors';
import { TaskService } from '../server/tasks';
import { roleHasCapability } from '../domain/auth';
import { FreshnessRefresh } from './freshness-refresh';
export async function OperationsSummary({membership:m}:{membership:Membership}){
 const db=database();const d=await new DashboardService(db,m.organizationId,m.userId).summary();const devices=await new SensorService(db,m.organizationId,m.userId).overview();const problems=devices.filter(d=>d.health!=='healthy');
 const finance=roleHasCapability(m.role,'economics.read')?await new EconomicsService(db,m.organizationId,m.userId).overview():null;
 const tasks=m.role==='field_worker'?await new TaskService(db,m.organizationId,m.userId).list({view:'mine'}):null;
 return <section className="panel dashboard-panel"><FreshnessRefresh/><h2>{m.role==='field_worker'?'Your field work':'Operations at a glance'}</h2>
 {tasks&&<section><h3><Link href="/tasks">My assigned tasks →</Link></h3>{tasks.length?tasks.slice(0,5).map(t=><p key={t.id}><Link href={`/tasks/${t.id}`}>{t.title}</Link> · {t.priority} · {t.pen_name??t.farm_name}</p>):<p>No active assigned work.</p>}</section>}
 <div className="metrics"><section className="metric"><h2>Expected livestock</h2><strong>{d.livestock.expected}</strong><p>All ledger events</p></section><section className="metric"><h2>Mortality · 30 days</h2><strong>{d.livestock.mortality}</strong></section><section className="metric"><h2>Active cycles</h2><strong>{d.production.active}</strong><p><Link href="/cycles">{d.production.closing_soon} due within 7 days or overdue</Link></p></section></div>
 {Number(d.counts.unresolved)>0&&<p className="error">{d.counts.unresolved} pens have a latest count variance without linked reconciliation. These are historical exceptions; review fresh evidence before correcting.</p>}
 {finance&&<p><Link href="/economics">Economic ledger</Link>: expenses {finance.summary.currency} {finance.summary.expenses} · revenue {finance.summary.revenue} · gross margin {finance.summary.margin} (all recorded dates).</p>}
 <h3><Link href="/environment">Environmental exceptions →</Link></h3>{!devices.length?<p>No sensor coverage configured.</p>:!problems.length?<p>All {devices.length} displayed devices have fresh, valid readings within configured limits.</p>:<><p>{problems.length} of {devices.length} displayed devices need attention (up to 200 devices checked).</p>{problems.slice(0,5).map(d=><p key={d.id}><Link href={d.pen_id?`/pens/${d.pen_id}/location?sensor=${d.id}`:`/environment/${d.id}`}>{d.name}</Link> · <strong>{d.health}</strong></p>)}</>}
 </section>;
}
