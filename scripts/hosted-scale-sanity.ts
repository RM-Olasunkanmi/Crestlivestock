import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { Client } from "pg";
import type { Database, Sql } from "../src/server/database";
import { DashboardService } from "../src/server/dashboard";
import { GeographyService } from "../src/server/geography";
import { SensorService } from "../src/server/sensors";

if (process.env.CREST_HOSTED_SCALE_TEST !== "true") throw new Error("Set CREST_HOSTED_SCALE_TEST=true explicitly.");
if (!process.env.MIGRATION_DATABASE_URL) throw new Error("Set MIGRATION_DATABASE_URL in .env.staging.local.");

type PlanNode = { [key: string]: unknown; Plans?: PlanNode[] };
const elapsed = async <T>(work: () => Promise<T>) => { const start = performance.now(); const value = await work(); return { value, ms: performance.now() - start }; };
const planSummary = (node: PlanNode): { nodes: string[]; indexes: string[]; executionMs?: number } => {
  const nodes: string[] = [], indexes: string[] = [];
  const visit = (current: PlanNode) => {
    if (typeof current["Node Type"] === "string") nodes.push(current["Node Type"]);
    if (typeof current["Index Name"] === "string") indexes.push(current["Index Name"]);
    current.Plans?.forEach(visit);
  };
  visit(node);
  return { nodes: [...new Set(nodes)], indexes: [...new Set(indexes)] };
};

async function main() {
  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await client.connect();
  const query: Sql["query"] = async (text, params) => (await client.query(text, params)).rows;
  const sql: Sql = { query };
  const db: Database = { query, transaction: work => work(sql), close: async () => {} };
  const organizationId = randomUUID(), userId = randomUUID(), farmId = randomUUID(), zoneId = randomUUID(), penId = randomUUID();
  const sensorIds = Array.from({ length: 20 }, () => randomUUID());
  const metrics = [{ metric: "temperature", unit: "C" }, { metric: "humidity", unit: "pct" }, { metric: "ammonia", unit: "ppm" }];
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout='15min'");
    await client.query("SET LOCAL lock_timeout='30s'");
    await client.query("INSERT INTO users(id,email,password_hash) VALUES($1,$2,'scale-test-not-a-login-hash')", [userId, `e2e-staging-scale-${randomUUID()}@example.test`]);
    await client.query("INSERT INTO organizations(id,name,slug) VALUES($1,'E2E-STAGING-SCALE-ROLLBACK',$2)", [organizationId, `e2e-staging-scale-${randomUUID()}`]);
    await client.query("INSERT INTO organization_memberships(organization_id,user_id,role,status) VALUES($1,$2,'owner','active')", [organizationId, userId]);
    await client.query("INSERT INTO farms(id,organization_id,name,code,created_by_user_id) VALUES($1,$2,'E2E-STAGING Scale Farm','SCALE', $3)", [farmId, organizationId, userId]);
    await client.query("INSERT INTO zones(id,organization_id,farm_id,name,code,created_by_user_id) VALUES($1,$2,$3,'Scale Zone','SCALE',$4)", [zoneId, organizationId, farmId, userId]);
    await client.query("INSERT INTO pens(id,organization_id,zone_id,name,code,species,created_by_user_id) VALUES($1,$2,$3,'Scale Pen','SCALE','synthetic',$4)", [penId, organizationId, zoneId, userId]);
    await client.query(`INSERT INTO sensor_devices(id,organization_id,farm_id,zone_id,pen_id,name,external_device_id,device_type,installed_at,stale_after_minutes,offline_after_minutes,created_by_user_id)
      SELECT id,$1,$2,$3,$4,'Scale Sensor '||ord,'E2E-STAGING-SCALE-'||ord,'synthetic',clock_timestamp()-interval '1 day',10080,43200,$5
      FROM unnest($6::uuid[]) WITH ORDINALITY AS d(id,ord)`, [organizationId, farmId, zoneId, penId, userId, sensorIds]);
    for (const metric of metrics) await client.query(`INSERT INTO sensor_channels(organization_id,sensor_id,metric,unit,warning_high,critical_high,created_by_user_id)
      SELECT $1,id,$2,$3,30,40,$4 FROM unnest($5::uuid[]) AS d(id)`, [organizationId, metric.metric, metric.unit, userId, sensorIds]);

    await client.query("SET LOCAL ROLE crest_app");
    await client.query("SELECT set_config('crest.organization_id',$1,true)", [organizationId]);
    const sensors = new SensorService(db, organizationId, userId);
    const firstBatch = Array.from({ length: 200 }, (_, index) => {
      const metric = metrics[index % metrics.length];
      return { id: randomUUID(), sensorId: sensorIds[index % sensorIds.length], metric: metric.metric, unit: metric.unit,
        value: 20 + index % 25, observedAt: new Date(Date.now() - (20_000 - index) * 1000).toISOString(), quality: "valid" as const, source: "E2E-STAGING scale service batch" };
    });
    const serviceIngest = await elapsed(() => sensors.ingest(firstBatch));
    const bulkIngest = await elapsed(() => query(`INSERT INTO sensor_readings(id,organization_id,sensor_id,metric,value,unit,observed_at,quality,source,created_by_user_id)
      SELECT gen_random_uuid(),$1,d.id,CASE g%3 WHEN 0 THEN 'temperature' WHEN 1 THEN 'humidity' ELSE 'ammonia' END,
        20+(g%25),CASE g%3 WHEN 0 THEN 'C' WHEN 1 THEN 'pct' ELSE 'ppm' END,
        clock_timestamp()-make_interval(secs => 20000-g),'valid','E2E-STAGING scale bulk',$2
      FROM generate_series(201,20000) g JOIN unnest($3::uuid[]) WITH ORDINALITY d(id,ord) ON d.ord=((g-1)%20)+1`, [organizationId, userId, sensorIds]));
    const [{ count: readingCount }] = await query<{ count: string }>("SELECT count(*)::text count FROM sensor_readings");
    const overview = await elapsed(() => sensors.overview());
    const history = await elapsed(() => sensors.detail(sensorIds[0]));
    const dashboard = await elapsed(() => new DashboardService(db, organizationId, userId).summary());

    const latestPlan = await query<{ "QUERY PLAN": [{ Plan: PlanNode; "Execution Time": number }] }>(`EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON)
      SELECT r.* FROM sensor_channels c JOIN LATERAL (SELECT * FROM sensor_readings r WHERE r.organization_id=c.organization_id AND r.sensor_id=c.sensor_id AND r.metric=c.metric ORDER BY observed_at DESC,received_at DESC,id DESC LIMIT 1) r ON true WHERE c.sensor_id=ANY($1::uuid[])`, [sensorIds]);
    const historyPlan = await query<{ "QUERY PLAN": [{ Plan: PlanNode; "Execution Time": number }] }>(`EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM sensor_readings WHERE sensor_id=$1 ORDER BY received_at DESC,id DESC LIMIT 100`, [sensorIds[0]]);

    const spatialInsert = await elapsed(async () => {
      await query(`INSERT INTO farm_geo_features(id,organization_id,farm_id,name,feature_type,geometry,source,acquired_at,capture_method,created_by_user_id)
        SELECT gen_random_uuid(),$1,$2,'Scale boundary '||g,'zone_boundary',jsonb_build_object('type','Polygon','coordinates',jsonb_build_array(jsonb_build_array(
          jsonb_build_array(-1.2+(g%25)*0.01,51.8+floor(g/25)*0.01),jsonb_build_array(-1.195+(g%25)*0.01,51.8+floor(g/25)*0.01),
          jsonb_build_array(-1.195+(g%25)*0.01,51.805+floor(g/25)*0.01),jsonb_build_array(-1.2+(g%25)*0.01,51.805+floor(g/25)*0.01),
          jsonb_build_array(-1.2+(g%25)*0.01,51.8+floor(g/25)*0.01)))),'E2E-STAGING scale',clock_timestamp()-interval '1 day','synthetic',$3
        FROM generate_series(0,499) g`, [organizationId, farmId, userId]);
      await query(`INSERT INTO farm_geo_features(id,organization_id,farm_id,name,feature_type,geometry,source,acquired_at,capture_method,created_by_user_id)
        SELECT gen_random_uuid(),$1,$2,'Scale point '||g,'access_point',jsonb_build_object('type','Point','coordinates',jsonb_build_array(-1.2+(g%50)*0.005,51.8+floor(g/50)*0.005)),
          'E2E-STAGING scale',clock_timestamp()-interval '1 day','synthetic',$3 FROM generate_series(1,1500) g`, [organizationId, farmId, userId]);
    });
    const [{ count: featureCount }] = await query<{ count: string }>("SELECT count(*)::text count FROM farm_geo_features");
    const geography = new GeographyService(db, organizationId, userId);
    const nearest = await elapsed(() => geography.nearestFeatures(farmId, [-1.1, 51.9], 10));
    const containment = await elapsed(() => geography.withinFarmBoundary(farmId, [-1.1, 51.9]));
    const extent = await elapsed(() => geography.extentOfFarm(farmId));
    const countByType = await elapsed(() => geography.countByType(farmId));
    const spatialPlans: Record<string, unknown> = {};
    const explain = async (name: string, text: string, params: unknown[]) => {
      const [row] = await query<{ "QUERY PLAN": [{ Plan: PlanNode; "Execution Time": number }] }>(`EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) ${text}`, params);
      const result = row["QUERY PLAN"][0]; spatialPlans[name] = { ...planSummary(result.Plan), executionMs: result["Execution Time"] };
    };
    await explain("nearest", "SELECT id FROM farm_geo_features WHERE farm_id=$1 AND feature_type NOT IN ('farm_boundary','zone_boundary') AND geom IS NOT NULL ORDER BY geom::geography<->ST_SetSRID(ST_MakePoint($2,$3),4326)::geography LIMIT 10", [farmId, -1.1, 51.9]);
    await explain("containment", "SELECT id FROM farm_geo_features WHERE farm_id=$1 AND feature_type IN ('farm_boundary','zone_boundary') AND geom IS NOT NULL AND ST_Contains(geom,ST_SetSRID(ST_MakePoint($2,$3),4326))", [farmId, -1.1, 51.9]);
    await explain("bbox", "SELECT id FROM farm_geo_features WHERE farm_id=$1 AND geom && ST_MakeEnvelope($2,$3,$4,$5,4326)", [farmId, -1.15, 51.85, -1.05, 51.95]);
    await explain("extent", "SELECT ST_Extent(geom) FROM farm_geo_features WHERE farm_id=$1", [farmId]);

    const latest = latestPlan[0]["QUERY PLAN"][0], historyResult = historyPlan[0]["QUERY PLAN"][0];
    console.log(JSON.stringify({
      label: "staging sanity test, not a production benchmark", rollback: true,
      telemetry: { sensors: sensorIds.length, channels: sensorIds.length * metrics.length, readings: Number(readingCount), serviceBatchRows: 200,
        serviceBatchMs: serviceIngest.ms, bulkRows: 19_800, bulkMs: bulkIngest.ms, overviewMs: overview.ms, overviewDevices: overview.value.length,
        historyMs: history.ms, historyRows: history.value.history.length, dashboardMs: dashboard.ms,
        latestPlan: { ...planSummary(latest.Plan), executionMs: latest["Execution Time"] }, historyPlan: { ...planSummary(historyResult.Plan), executionMs: historyResult["Execution Time"] } },
      spatial: { features: Number(featureCount), insertMs: spatialInsert.ms, nearestMs: nearest.ms, nearestRows: nearest.value.length,
        containmentMs: containment.ms, containmentRows: containment.value.length, extentMs: extent.ms, extent: extent.value,
        countByTypeMs: countByType.ms, counts: countByType.value, plans: spatialPlans },
    }, null, 2));
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    await client.end();
  }
}

main().catch(error => { console.error(error instanceof Error ? error.message : "Scale sanity test failed."); process.exitCode = 1; });
