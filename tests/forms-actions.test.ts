import {it,expect,vi} from 'vitest';
import {DomainError} from '../src/server/livestock';
const mocks=vi.hoisted(()=>({write:vi.fn()}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
vi.mock('next/navigation',()=>({redirect:vi.fn()}));
vi.mock('../src/server/context',()=>({resolveContext:async()=>({role:'owner',service:{createFarm:mocks.write,createZone:mocks.write,createPen:mocks.write,recordEvent:mocks.write,recordCount:mocks.write}})}));
import {saveRecord} from '../src/app/actions';
it.each(['farm','zone','pen','event','count'])('%s action retains all submitted fields on a service validation error',async kind=>{
 mocks.write.mockRejectedValueOnce(new DomainError('Correct this record'));const data=new FormData();
 for(const [k,v] of Object.entries({id:crypto.randomUUID(),name:'Entered name',code:'CODE',description:'Description',species:'Goat',capacity:'10',eventType:'mortality',quantity:'-99',occurredAt:'2026-09-01T10:00:00',observedCount:'12',observedAt:'2026-09-01T10:00:00',note:'Keep my notes',source:'Field reference'}))data.set(k,v);
 const state=await saveRecord(kind,crypto.randomUUID(),{error:''},data);expect(state.error).toBe('Correct this record');expect(state.attempt).toBe(1);expect(state.values).toMatchObject({name:'Entered name',species:'Goat',eventType:'mortality',quantity:'-99',note:'Keep my notes',observedCount:'12'});
});
it('reconciliation retains its entered reason after stale-evidence rejection',async()=>{
 mocks.write.mockRejectedValueOnce(new DomainError('Record a fresh count'));const data=new FormData();data.set('eventType','reconciliation');data.set('note','Count checked beside feeder');data.set('quantity','-2');data.set('source','Count sheet');data.set('occurredAt','2026-09-01T10:00:00');
 const state=await saveRecord('event',crypto.randomUUID(),{error:'',attempt:1},data);expect(state.values?.note).toBe('Count checked beside feeder');expect(state.attempt).toBe(2);
});
