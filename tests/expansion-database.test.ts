import { beforeAll,afterAll,it,expect } from "vitest";
import { embeddedDatabase,postgresDatabase,type Database } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { createAccount,serviceFor } from "../src/server/auth";
import { CycleService } from "../src/server/cycles";
import { AuthorizationError } from "../src/server/livestock";
import { EconomicsService } from "../src/server/economics";
import { SensorService } from "../src/server/sensors";
import { TaskService } from "../src/server/tasks";
import { GeographyService } from "../src/server/geography";
import { CaptureService } from "../src/server/captures";
import type { CaptureStorage } from "../src/server/capture-storage";
let db:Database;
beforeAll(async()=>{db=process.env.TEST_DATABASE_URL?postgresDatabase(process.env.TEST_DATABASE_URL):embeddedDatabase();await migrate(db);});
afterAll(async()=>{await db.close();});
async function fixture(){
 const key=crypto.randomUUID(); const owner=await createAccount(`${key}@example.test`,'strong-test-password','Expansion',`exp-${key}`,db);
 const livestock=serviceFor({...owner,role:'owner'},db);
 const farm=await livestock.createFarm({name:'Farm',code:'F'});const zone=await livestock.createZone({name:'Zone',code:'Z',farmId:farm.id});const pen=await livestock.createPen({name:'Pen',code:'P',zoneId:zone.id,species:'Goat'});
 const scope={farmId:farm.id,zoneId:zone.id,penId:pen.id};const cycles=new CycleService(db,owner.organizationId,owner.userId);
 const input={id:crypto.randomUUID(),...scope,name:'Grow out',code:'C',species:'Goat',productionType:'grow_out',startAt:new Date(Date.now()-10000).toISOString(),plannedEndAt:null,notes:''};
 return {owner,livestock,farm,zone,pen,scope,cycles,input};
}
it('cycles preserve opening and closing versions after later events',async()=>{
 const f=await fixture();const event=(quantity:number,eventType:string)=>f.livestock.recordEvent({id:crypto.randomUUID(),penId:f.pen.id,eventType,quantity,occurredAt:new Date().toISOString(),source:'Test'});
 await event(100,'opening_balance');const c=await f.cycles.create(f.input);await f.cycles.transition({id:c.id,status:'active',note:''});
 await event(10,'acquisition');await event(-2,'mortality');await event(-8,'sale');
 const closed=await f.cycles.transition({id:c.id,status:'completed',note:'Approve current ledger as closing evidence'});
 expect(closed.closed_by_user_id).toBe(f.owner.userId);await event(20,'birth');const d=await f.cycles.detail(c.id);
 expect(d.opening).toBe(100);expect(d.closing).toBe(100);expect(d.additions).toBe(10);expect(d.mortality).toBe(2);expect(d.removals).toBe(8);expect(d.survival).toBeCloseTo(98.1818);
 await expect(f.cycles.transition({id:c.id,status:'active',note:''})).rejects.toThrow();
 await expect(db.query("UPDATE production_cycles SET opening_evidence='{}' WHERE id=$1",[c.id])).rejects.toThrow();
});
it('cycle lifecycle, explicit close confirmation and overlapping scope are enforced',async()=>{
 const f=await fixture();const c=await f.cycles.create(f.input);
 await expect(f.cycles.transition({id:c.id,status:'completed',note:'skip'})).rejects.toThrow();
 await expect(db.query("UPDATE production_cycles SET status='completed' WHERE id=$1",[c.id])).rejects.toThrow();
 await f.cycles.transition({id:c.id,status:'active',note:''});
 await expect(f.cycles.transition({id:c.id,status:'completed',note:''})).rejects.toThrow();
 const other=await f.cycles.create({...f.input,id:crypto.randomUUID(),code:'C2',penId:null,zoneId:null});
 await expect(f.cycles.transition({id:other.id,status:'active',note:''})).rejects.toThrow();
});
it('cycles deny cross-tenant access, forged hierarchy and revoked membership',async()=>{
 const f=await fixture(),g=await fixture();const c=await f.cycles.create(f.input);
 await expect(g.cycles.detail(c.id)).rejects.toThrow('not found');
 await expect(g.cycles.create({...g.input,zoneId:f.zone.id,penId:f.pen.id})).rejects.toThrow();
 await db.query("UPDATE organization_memberships SET status='revoked' WHERE user_id=$1",[f.owner.userId]);
 await expect(f.cycles.list()).rejects.toThrow(AuthorizationError);
});
it('farm cycle closes only its activation pen set',async()=>{
 const f=await fixture();const c=await f.cycles.create({...f.input,penId:null,zoneId:null});await f.cycles.transition({id:c.id,status:'active',note:''});
 await f.livestock.createPen({name:'Later pen',code:'P2',zoneId:f.zone.id,species:'Goat'});
 const closed=await f.cycles.transition({id:c.id,status:'completed',note:'Ledger approved'});expect(closed.closing_evidence?.pens).toHaveLength(1);
});
it('economics uses exact decimals and explicit immutable reversals',async()=>{
 const f=await fixture();const e=new EconomicsService(db,f.owner.organizationId,f.owner.userId);
 const input={id:crypto.randomUUID(),...f.scope,cycleId:null,kind:'expense',category:'feed',amount:'0.10',currency:'USD',quantity:null,unit:null,description:'Feed invoice',occurredAt:new Date().toISOString()};
 const r=await e.record(input);await e.record({...input,id:crypto.randomUUID(),amount:'0.20'});
 expect((await e.overview()).summary.expenses).toBe('0.30');
 await e.reverse({id:crypto.randomUUID(),recordId:r.id,reason:'Duplicate invoice'});
 expect((await e.overview()).summary.expenses).toBe('0.20');
 await expect(e.reverse({id:crypto.randomUUID(),recordId:r.id,reason:'Again'})).rejects.toThrow();
 await expect(db.query('UPDATE economic_records SET amount=4 WHERE id=$1',[r.id])).rejects.toThrow();
 await expect(e.record({...input,id:crypto.randomUUID(),currency:'EUR'})).rejects.toThrow();
 await expect(e.record({...input,id:crypto.randomUUID(),amount:'-10'})).rejects.toThrow();
});
it('economics rejects foreign cycles, wrong farms and unavailable financial roles',async()=>{
 const f=await fixture(),g=await fixture();const c=await f.cycles.create(f.input);const e=new EconomicsService(db,g.owner.organizationId,g.owner.userId);
 const input={id:crypto.randomUUID(),...g.scope,cycleId:c.id,kind:'expense',category:'feed',amount:'10.00',currency:'USD',quantity:null,unit:null,description:'Invoice',occurredAt:new Date().toISOString()};
 await expect(e.record(input)).rejects.toThrow();
 const anotherFarm=await f.livestock.createFarm({name:'Other',code:'F2'});
 await expect(new EconomicsService(db,f.owner.organizationId,f.owner.userId).record({...input,farmId:anotherFarm.id,zoneId:null,penId:null})).rejects.toThrow();
 await db.query("UPDATE organization_memberships SET role='field_worker' WHERE user_id=$1",[g.owner.userId]);
 await expect(e.overview()).rejects.toThrow(AuthorizationError);await expect(e.record({...input,cycleId:null})).rejects.toThrow(AuthorizationError);
});
async function sensorFixture(){const f=await fixture();const s=new SensorService(db,f.owner.organizationId,f.owner.userId);const device=await s.register({id:crypto.randomUUID(),...f.scope,name:'T-04',externalDeviceId:'T-04',deviceType:'environment',manufacturer:null,model:null,installedAt:null,staleAfterMinutes:15,offlineAfterMinutes:60});await s.channel({sensorId:device.id,metric:'temperature',unit:'C',warningLow:null,warningHigh:30,criticalLow:null,criticalHigh:35});return {...f,s,device};}
it('sensor ingestion is append-only, retry-safe and refuses conflicting IDs and units',async()=>{
 const f=await sensorFixture();const r={id:crypto.randomUUID(),sensorId:f.device.id,metric:'temperature',value:37,unit:'C',quality:'valid',source:'Gateway fixture',observedAt:new Date().toISOString()};
 await f.s.ingest([r]);await f.s.ingest([r]);expect((await f.s.detail(f.device.id)).history).toHaveLength(1);expect((await f.s.overview())[0].health).toBe('critical');
 await expect(f.s.ingest([{...r,value:20}])).rejects.toThrow();await expect(f.s.ingest([{...r,id:crypto.randomUUID(),unit:'F'}])).rejects.toThrow();
 await expect(db.query('DELETE FROM sensor_readings WHERE id=$1',[r.id])).rejects.toThrow();
});
it('out of order telemetry retains newest observed state and old data becomes offline',async()=>{
 const f=await sensorFixture();const old=new Date(Date.now()-7200000).toISOString();
 await f.s.ingest([{id:crypto.randomUUID(),sensorId:f.device.id,metric:'temperature',value:20,unit:'C',quality:'valid',source:'Delayed import',observedAt:old}]);expect((await f.s.overview())[0].health).toBe('offline');
 const fresh=new Date().toISOString();await f.s.ingest([{id:crypto.randomUUID(),sensorId:f.device.id,metric:'temperature',value:20,unit:'C',quality:'valid',source:'Gateway',observedAt:fresh}]);
 await f.s.ingest([{id:crypto.randomUUID(),sensorId:f.device.id,metric:'temperature',value:40,unit:'C',quality:'valid',source:'Delayed import',observedAt:old}]);const d=(await f.s.overview())[0];expect(d.health).toBe('healthy');expect(new Date(d.last_seen_at!).toISOString()).toBe(fresh);
});
it('sensor scope, membership and ingestion capability cannot be forged',async()=>{
 const f=await sensorFixture(),g=await fixture();const s=new SensorService(db,g.owner.organizationId,g.owner.userId);
 await expect(s.detail(f.device.id)).rejects.toThrow('not found');await expect(s.ingest([{id:crypto.randomUUID(),sensorId:f.device.id,metric:'temperature',value:20,unit:'C',quality:'valid',source:'Forged',observedAt:new Date().toISOString()}])).rejects.toThrow();
 await db.query("UPDATE organization_memberships SET role='field_worker' WHERE user_id=$1",[f.owner.userId]);
 await expect(f.s.ingest([{id:crypto.randomUUID(),sensorId:f.device.id,metric:'temperature',value:20,unit:'C',quality:'valid',source:'Forged',observedAt:new Date().toISOString()}])).rejects.toThrow(AuthorizationError);
});
it('measured pen coordinates reject out-of-bounds and preserve relocation history',async()=>{
 const f=await sensorFixture();await f.s.layout({penId:f.pen.id,lengthM:10,widthM:20,heightM:3,gridIntervalM:2,originDescription:'Front left door',orientationDegrees:0,referenceLabel:'Local metres'});
 const p={id:crypto.randomUUID(),sensorId:f.device.id,penId:f.pen.id,localX:4.2,localY:9.8,localZ:2.1,locationLabel:'T-04',landmarkDescription:'Rear ventilation side',referenceCaptureId:null};
 await f.s.place(p);await expect(f.s.place({...p,id:crypto.randomUUID(),localX:11})).rejects.toThrow();
 await f.s.place({...p,id:crypto.randomUUID(),localX:5});expect((await f.s.overview())[0].placement?.local_x).toBe(5);
 expect(await db.query('SELECT id FROM sensor_placements WHERE sensor_id=$1',[f.device.id])).toHaveLength(2);
});
function fakeCaptureStorage():CaptureStorage{const objects=new Map<string,Buffer>();return {
 async upload({organizationId,penId,captureId,extension,bytes}){const key=`${organizationId}/${penId}/${captureId}.${extension}`;objects.set(key,bytes);return key;},
 async resolveViewUrl(fileReference){return `https://fake.storage.test/${fileReference}?signed=1`;},
 async delete(fileReference){objects.delete(fileReference);},
};}
it('a sensor placement can optionally reference a pen capture, and only one from the same pen and organization',async()=>{
 const f=await sensorFixture();await f.s.layout({penId:f.pen.id,lengthM:10,widthM:20,heightM:3,gridIntervalM:2,originDescription:'Front left door',orientationDegrees:0,referenceLabel:'Local metres'});
 const captures=new CaptureService(db,f.owner.organizationId,f.owner.userId,fakeCaptureStorage());
 const bytes=Buffer.from([0xff,0xd8,0xff,0xd9]);
 const capture=await captures.upload({id:crypto.randomUUID(),penId:f.pen.id,captureType:'photo',contentType:'image/jpeg',byteLength:bytes.byteLength,capturedAt:new Date().toISOString(),viewpoint:'Ceiling corner, facing the feeder',notes:''},bytes);
 await f.s.place({id:crypto.randomUUID(),sensorId:f.device.id,penId:f.pen.id,localX:1,localY:1,localZ:null,locationLabel:'Corner mount',landmarkDescription:'Above the feeder',referenceCaptureId:capture.capture_id});
 expect((await f.s.detail(f.device.id)).placement?.reference_capture_id).toBe(capture.capture_id);
 // A sensor still works fully with no reference photo -- the field is optional supporting evidence.
 const unphotographed=await f.s.place({id:crypto.randomUUID(),sensorId:f.device.id,penId:f.pen.id,localX:2,localY:2,localZ:null,locationLabel:'Wall mount',landmarkDescription:'East wall',referenceCaptureId:null});
 expect(unphotographed).toBeTruthy();
 // Cross-pen: a capture recorded for a different pen cannot be referenced, even within the same organization.
 const otherPen=await f.livestock.createPen({name:'Other pen',code:'P2',zoneId:f.zone.id,species:'Goat'});
 const crossPenCapture=await captures.upload({id:crypto.randomUUID(),penId:otherPen.id,captureType:'photo',contentType:'image/jpeg',byteLength:bytes.byteLength,capturedAt:new Date().toISOString(),viewpoint:'Different pen entirely',notes:''},bytes);
 await expect(f.s.place({id:crypto.randomUUID(),sensorId:f.device.id,penId:f.pen.id,localX:3,localY:3,localZ:null,locationLabel:'Bad ref',landmarkDescription:'Should be rejected',referenceCaptureId:crossPenCapture.capture_id})).rejects.toThrow();
 // Cross-tenant: a capture id that exists only in another organization cannot be referenced either.
 const g=await sensorFixture();
 const otherCaptures=new CaptureService(db,g.owner.organizationId,g.owner.userId,fakeCaptureStorage());
 await g.s.layout({penId:g.pen.id,lengthM:10,widthM:20,heightM:3,gridIntervalM:2,originDescription:'Door',orientationDegrees:0,referenceLabel:'Local metres'});
 const foreignCapture=await otherCaptures.upload({id:crypto.randomUUID(),penId:g.pen.id,captureType:'photo',contentType:'image/jpeg',byteLength:bytes.byteLength,capturedAt:new Date().toISOString(),viewpoint:'Another tenant entirely',notes:''},bytes);
 await expect(f.s.place({id:crypto.randomUUID(),sensorId:f.device.id,penId:f.pen.id,localX:4,localY:4,localZ:null,locationLabel:'Bad tenant ref',landmarkDescription:'Should be rejected',referenceCaptureId:foreignCapture.capture_id})).rejects.toThrow();
},90_000);
it('linked sensor tasks enforce exact scope and retain the worker observation workflow',async()=>{
 const f=await sensorFixture();const tasks=new TaskService(db,f.owner.organizationId,f.owner.userId);
 const input={id:crypto.randomUUID(),...f.scope,title:'Check sensor',instructions:'Locate T-04',taskType:'sensor_check',priority:'high',dueAt:null,assignedToUserId:f.owner.userId,sensorId:f.device.id};
 const t=await tasks.create(input);expect((await tasks.detail(t.id)).sensors[0].id).toBe(f.device.id);
 await expect(tasks.create({...input,id:crypto.randomUUID(),penId:null})).rejects.toThrow();
 await tasks.transition({id:t.id,status:'in_progress',note:''});await tasks.observe({id:crypto.randomUUID(),...f.scope,taskId:t.id,category:'sensor',severity:'concern',note:'Sensor cable loose beside feeder lane',observedAt:new Date().toISOString()});await tasks.transition({id:t.id,status:'completed',note:'Reconnected'});
 expect((await tasks.detail(t.id)).observations).toHaveLength(1);
});
it('GIS preserves provenance, rejects malformed direct SQL and isolates tenants',async()=>{
 const f=await fixture(),g=await fixture();const geo=new GeographyService(db,f.owner.organizationId,f.owner.userId);
 const r=await geo.record({id:crypto.randomUUID(),...f.scope,name:'Water point',featureType:'water_source',geometry:{type:'Point',coordinates:[7.1,9.2]},srid:4326,source:'Survey fixture',acquiredAt:new Date().toISOString(),captureMethod:'GNSS field survey',accuracyM:null});
 expect((await geo.list(f.farm.id))[0].accuracy_m).toBeNull();expect(await new GeographyService(db,g.owner.organizationId,g.owner.userId).list(f.farm.id)).toEqual([]);
 await expect(db.query('UPDATE farm_geo_features SET geometry=$1 WHERE id=$2',[JSON.stringify({type:'Point',coordinates:[1,2]}),r.id])).rejects.toThrow();
 await expect(db.query("INSERT INTO farm_geo_features(id,organization_id,farm_id,name,feature_type,geometry,source,acquired_at,capture_method,created_by_user_id) VALUES($1,$2,$3,'Bad','water_source','{}','Test',now(),'manual',$4)",[crypto.randomUUID(),f.owner.organizationId,f.farm.id,f.owner.userId])).rejects.toThrow();
});
it('spatial repository computes extent, containment and nearest-feature queries (PostGIS or JS fallback, same answers)',async()=>{
 const f=await fixture();const geo=new GeographyService(db,f.owner.organizationId,f.owner.userId);
 const boundary:[number,number][]=[[10,10],[10,20],[20,20],[20,10],[10,10]];
 await geo.record({id:crypto.randomUUID(),...f.scope,zoneId:null,penId:null,name:'Farm edge',featureType:'farm_boundary',geometry:{type:'Polygon',coordinates:[boundary]},srid:4326,source:'Survey fixture',acquiredAt:new Date().toISOString(),captureMethod:'GNSS field survey',accuracyM:null});
 const near=await geo.record({id:crypto.randomUUID(),...f.scope,name:'Water point',featureType:'water_source',geometry:{type:'Point',coordinates:[15,15]},srid:4326,source:'Survey fixture',acquiredAt:new Date().toISOString(),captureMethod:'GNSS field survey',accuracyM:null});
 const far=await geo.record({id:crypto.randomUUID(),...f.scope,name:'Far hazard',featureType:'hazard',geometry:{type:'Point',coordinates:[19.9,19.9]},srid:4326,source:'Survey fixture',acquiredAt:new Date().toISOString(),captureMethod:'GNSS field survey',accuracyM:null});

 expect(await geo.extentOfFarm(f.farm.id)).toEqual({minLon:10,minLat:10,maxLon:20,maxLat:20});
 expect(await geo.extentOfFarm(crypto.randomUUID())).toBeNull();

 const inside=await geo.withinFarmBoundary(f.farm.id,[15,15]);
 expect(inside).toHaveLength(1);expect(inside[0].feature_type).toBe('farm_boundary');
 expect(await geo.withinFarmBoundary(f.farm.id,[0,0])).toEqual([]);

 const nearest=await geo.nearestFeatures(f.farm.id,[15,15],5);
 expect(nearest.map(n=>n.id)).toEqual([near.id,far.id]);
 expect(nearest[0].distanceM).toBe(0);expect(nearest[1].distanceM).toBeGreaterThan(0);
 expect(await geo.nearestFeatures(f.farm.id,[15,15],1)).toHaveLength(1);

 expect(await geo.countByType(f.farm.id)).toEqual({farm_boundary:1,water_source:1,hazard:1});
});
it('mixed species are excluded from cycle snapshots and cancellation freezes metrics',async()=>{
 const f=await fixture();await f.livestock.createPen({name:'Pigs',code:'PIG',zoneId:f.zone.id,species:'Pig'});
 const c=await f.cycles.create({...f.input,penId:null,zoneId:null});const active=await f.cycles.transition({id:c.id,status:'active',note:''});expect(active.opening_evidence?.pens).toHaveLength(1);expect(typeof active.opening_evidence?.pens[0].version).toBe('string');
 await f.cycles.transition({id:c.id,status:'cancelled',note:'Production plan stopped'});
 await f.livestock.recordEvent({id:crypto.randomUUID(),penId:f.pen.id,eventType:'acquisition',quantity:10,occurredAt:new Date().toISOString(),source:'After cancellation'});
 expect((await f.cycles.detail(c.id)).additions).toBe(0);
});
it('previously constructed hierarchy services deny revoked members and forged acting roles',async()=>{
 const f=await fixture();await db.query("UPDATE organization_memberships SET status='revoked' WHERE user_id=$1",[f.owner.userId]);
 await expect(f.livestock.createFarm({name:'Forbidden',code:'NO'})).rejects.toThrow(AuthorizationError);
 const g=await fixture();await db.query("UPDATE organization_memberships SET role='field_worker' WHERE user_id=$1",[g.owner.userId]);const worker=serviceFor({...g.owner,role:'field_worker'},db);
 await expect(worker.invite({email:'unavailable@example.test',role:'owner'},'owner')).rejects.toThrow(AuthorizationError);
});
