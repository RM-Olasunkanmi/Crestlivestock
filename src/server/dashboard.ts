import { OperationScope } from './operation-scope';
export class DashboardService extends OperationScope {
 summary(){return this.scoped(null,async tx=>{
  const [livestock]=await tx.query<{expected:string;mortality:string}>("SELECT COALESCE(sum(quantity),0)::text expected,COALESCE(-sum(quantity) FILTER(WHERE event_type='mortality' AND occurred_at>=clock_timestamp()-interval '30 days'),0)::text mortality FROM population_events");
  const [production]=await tx.query<{active:string;closing_soon:string}>("SELECT count(*) FILTER(WHERE status='active')::text active,count(*) FILTER(WHERE status='active' AND planned_end_at<=clock_timestamp()+interval '7 days')::text closing_soon FROM production_cycles");
  const [counts]=await tx.query<{unresolved:string}>(`WITH latest AS (SELECT DISTINCT ON(pen_id) * FROM physical_count_observations ORDER BY pen_id,observed_at DESC,recorded_at DESC,id DESC) SELECT count(*)::text unresolved FROM latest c WHERE c.observed_count<>c.expected_at_recording AND NOT EXISTS(SELECT 1 FROM population_events e WHERE e.observation_id=c.id)`);
  return {livestock,production,counts};
 });}
}
