# Render Hosted Testing Handoff

## Deployment Goal

Make the existing, already-verified Crest Livestock application reachable through a secure public
HTTPS URL on Render, for hosted product testing on phone and desktop with realistic farm data. This
is a deployment task only -- no product features, no architecture redesign, no database migration
away from Supabase, no auth-system change.

## Git Commit

`main` @ `a853862` ("Polish species-aware farm terminology before hosted testing"), clean tree,
`origin/main` aligned, at session start. Two small deployment-configuration changes were added on
top (see "Git Changes" below) and are ready to commit/push -- see "Ready for Founder Testing" for
exactly what is and isn't done yet.

## Render Service

Not yet created -- this agent has no Render account access (no Render CLI/MCP tool is available in
this environment, and no browser session for the Render dashboard). See "MANUAL RENDER
AUTHORIZATION REQUIRED" below for the exact steps the founder must perform.

Suggested/prepared name: `crest-livestock-staging`. Type: **Web Service** (Node runtime), not
Static Site, not a new Render Postgres.

## Region

**Frankfurt** (Render's EU region) recommended -- the existing Supabase project is in `eu-west-1`
(Ireland). Render does not offer an Ireland region; Frankfurt is the closest Render region to it.
This is a reasonable proximity choice, not a measured-latency claim.

## Runtime

Node, version 24 (matches `.github/workflows/foundation.yml`'s pinned CI Node version; the
repository's `package.json` `engines.node` requires `>=22.12.0`). Set `NODE_VERSION=24` in Render's
environment to pin it exactly, since Render's default Node version can drift from what CI uses.

## Build Command

```
npm ci && npm run build
```

Verified locally this session: `npm ci` (0 vulnerabilities), `npm run build` (Next.js 16.3.5,
Turbopack, all 27 routes compiled successfully).

## Start Command

```
npm run start:render
```

This is a new script added to `package.json` this session (see "Git Changes"): `next start
--hostname 0.0.0.0 --port ${PORT:-3000}`. The existing `start` script (`next start --hostname
127.0.0.1`) binds only to loopback and would make the app unreachable from outside the Render
container -- it was **not modified**, since it's still correct for local production-build testing.
`start:render` is a new, separate script so local behavior is unaffected. It listens on
`0.0.0.0` (external reachability) and on Render's injected `$PORT` (falling back to 3000 if unset,
for local testing of the same script).

## Health Check

`GET /api/health` is now a cheap liveness probe: no auth, no database/storage/network access,
always `200 {"status":"ok"}` while the process is up. Use this exact path as Render's
`healthCheckPath` -- a deploy-promotion probe that queries the database can time out promotion
under cold connections/pooler latency, which is why the deep checks were moved out of it.

`GET /api/readiness` carries the previous deep checks: coarse `ok`/`degraded` status plus
`db`/`migrations`/`storage` sub-statuses (`ok`/`unavailable`, `current`/`pending`/`unknown`,
`configured`/`unconfigured`) -- never a hostname, credential, SQL error, or bucket name. Returns
HTTP 503 when unhealthy. Use it for manual/monitoring verification, not as the Render health-check
path.

## Environment Variables

Names only, read directly from the application code (`src/server/database.ts`,
`src/server/auth.ts`, `src/server/capture-storage.ts`). No values are recorded here or anywhere in
this document.

| Variable | Classification | Purpose |
| --- | --- | --- |
| `NODE_ENV` | REQUIRED NON-SECRET | Set to `production`; gates SESSION_SECRET/PGlite production guards in `auth.ts`/`database.ts`. |
| `NODE_VERSION` | REQUIRED NON-SECRET | Pins Render's Node runtime to 24, matching CI. |
| `DATABASE_DRIVER` | REQUIRED NON-SECRET | Set to `postgres`. |
| `DATABASE_URL` | REQUIRED SERVER SECRET | The `crest_runtime` pooler connection string (see "Database Connection Mode"). |
| `SESSION_SECRET` | REQUIRED SERVER SECRET | Signs the HMAC session cookie (`src/server/auth.ts`). Must be a real random 32+ char value, not the `.env.example` placeholder -- the app throws in production if it detects the placeholder pattern. |
| `SUPABASE_URL` | REQUIRED NON-SECRET | Project URL for Supabase Storage calls. |
| `SUPABASE_SERVICE_ROLE_KEY` | REQUIRED SERVER SECRET | Storage auth key -- **never** prefix with `NEXT_PUBLIC_`; never sent to the browser. See "Security Findings" for a rotation concern. |
| `PEN_CAPTURE_BUCKET` | REQUIRED NON-SECRET | Storage bucket name (`Crestlivestock` per prior handoffs). |
| `MIGRATION_DATABASE_URL` | MIGRATION-ONLY | Admin/`postgres` role credential. Do **not** put this in the Render runtime service -- migrations are run manually/locally against staging (`npm run db:migrate`), not at Render app startup. |
| `RUNTIME_ROLE_PASSWORD`, `RUNTIME_ROLE_NAME` | MIGRATION-ONLY | Consumed only by `scripts/provision-runtime-role.ts`, never at runtime. |
| `TEST_DATABASE_URL`, `RUNTIME_DATABASE_URL` | TEST-ONLY | Used only by the test suite against a disposable/staging database; never in the Render runtime env. |
| `CREST_DEMO_MODE`, `PGLITE_DATA_DIR`, `DEMO_ORGANIZATION_SLUG` | LOCAL-ONLY | Only read on the `pglite` driver path (`database.ts:48`); irrelevant once `DATABASE_DRIVER=postgres` is set, do not configure on Render. |
| `CREST_LOCAL_PRODUCTION_TEST` | LOCAL-ONLY | Escape hatch for loopback production-build testing with PGlite; must **not** be set on Render (Render must use real Postgres). |

Only the REQUIRED rows (8 variables) should be entered into the Render dashboard's Environment tab.

## Database Connection Mode

Continue using the existing Supabase staging project (`upllftxmmlrojewlptkv`, `eu-west-1`,
Postgres 17.6) through the **session pooler** (`aws-1-eu-west-1.pooler.supabase.com:5432`), exactly
as already verified in `docs/POSTGRESQL_STAGING_HANDOFF.md` and `docs/STAGING_SETUP.md`. The direct
host is IPv6-only and was already proven unreachable from at least one prior environment -- do not
switch to it on Render without first confirming Render's outbound IPv6 support, and there is no
reason to make that change now since the pooler is already verified working.

Critical detail, already documented and must not be forgotten when entering `DATABASE_URL` into
Render: the pooler is multi-tenant and determines the target project from the **username**, which
must carry the `.{project-ref}` suffix -- i.e. `crest_runtime.upllftxmmlrojewlptkv`, not bare
`crest_runtime`. This applies to the runtime connection string exactly as documented in
`docs/STAGING_SETUP.md`.

`DATABASE_URL` on Render must be the **runtime** role's connection string (`crest_runtime.<ref>`),
never the migration/admin `postgres.<ref>` credential -- the runtime role is
`NOSUPERUSER`/`NOBYPASSRLS`/`NOCREATEDB`/`NOCREATEROLE`/`NOINHERIT`, already proven least-privilege
by `tests/runtime-role.test.ts` (5/5 passed against the real hosted role per
`docs/POSTGRESQL_STAGING_HANDOFF.md`).

## Connection Pooling

No change needed. `src/server/database.ts`'s `postgresDatabase()` creates one `pg.Pool` (`max: 8`)
per process, cached at module scope via `globalThis` (`database()` in `database.ts:59`) -- this is
already the correct persistent-process pattern for a long-running Render web service, not a
per-request pool. No ORM is used (`pg` directly); none was introduced this session.

## Supabase Runtime Role

`crest_runtime` (member of `crest_app` only, `NOLOGIN`-free but otherwise fully least-privilege --
see "Database Connection Mode"). This is the only role that should ever be configured as
`DATABASE_URL` on Render. Do not use the `postgres` superuser or any migration/admin credential as
the Render runtime `DATABASE_URL`.

## Storage Configuration

Existing real private Supabase Storage bucket (`Crestlivestock`), already verified end-to-end
against the real provider in `docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md` (9/9 checks passed,
including "unsigned direct object URL is denied" proving the bucket is genuinely private, not just
configured that way). `SupabaseCaptureStorage` (`src/server/capture-storage.ts`) sends both
`apikey` and `Authorization: Bearer` headers on every call, required for the newer opaque
`sb_secret_...` key format. No Render-side storage provisioning is needed or wanted -- do not create
a Render disk/bucket.

## Authentication/Cookie Verification

Reviewed `src/server/auth.ts` -- already production-safe, no changes required:
- `httpOnly: true`, `sameSite: "lax"`, `secure: process.env.NODE_ENV === "production"`, `path: "/"`.
- No `localhost` hardcoding anywhere in cookie config or redirect logic (no `BASE_URL`/`SITE_URL`
  environment reader exists in the codebase at all -- login/logout redirects are relative, not
  absolute-URL-based, so they need no Render-specific configuration).
- A production guard already refuses to boot with the example `SESSION_SECRET` placeholder
  (`auth.ts:18`) -- a real 32+ char random secret must be generated for Render, never reused from
  `.env.local`/`.env.staging.local`.

## Public URL

Not yet issued -- service has not been created (no Render account access this session). Will be
`https://crest-livestock-staging.onrender.com` (or whatever suffix Render assigns) once the founder
completes the manual steps below.

## Health Verification

Not yet run against a public URL (no deployment exists yet). `/api/health` was exercised locally
only, indirectly, via the full Playwright suite (which depends on the app serving correctly) -- not
independently curled this session, since no server was left running for it (see "Test Data
Created").

## Login Verification

Not yet performed against a hosted Render deployment -- blocked on the same manual authorization
step. Local Playwright coverage (`tests/e2e/auth.spec.ts`, run this session, 11/11 passing overall)
already proves the signup -> login -> cross-tenant-denial -> logout path works against a real
browser and a real (PGlite, locally) database; this is strong evidence the same code path will work
against hosted Postgres, since `docs/POSTGRESQL_STAGING_HANDOFF.md` already separately verified
signup/login against the real Supabase project at the service layer.

## Manual Farmer Journey

Not performed -- requires the public URL, which requires the manual Render authorization step
below. Not fabricated.

## Multi-Species Verification

Not performed against a hosted deployment this session. Locally verified this session (Playwright,
`tests/e2e/tasks.spec.ts`'s new poultry assertion, `tests/e2e/spatial.spec.ts`/`expansion.spec.ts`'s
goat assertions): poultry pens render "Local house layout" / "Save house layout"; goat pens render
"Local paddock layout" / "Save paddock layout" -- see `docs/FINAL_TERMINOLOGY_CLEANUP_HANDOFF.md`.

## Multi-Farm Verification

Not performed against a hosted deployment this session.

## Spatial Verification

Not performed against a hosted deployment this session. PostGIS status per
`docs/POSTGRESQL_STAGING_HANDOFF.md`: **not enabled** on the Supabase staging project as of the
last verified session (`CREATE EXTENSION postgis;` was never run there) -- this predates this
deployment task and is not something this task's scope (deployment only, no migrations) authorizes
fixing. Spatial UI code exists (pen layout/placement, farm GIS) and is exercised by the local
Playwright suite (`spatial.spec.ts`) against PGlite, which does not require PostGIS. If the founder
needs real PostGIS-backed spatial queries against hosted Postgres, that is a separate, already-scoped
follow-up task (`docs/SPATIAL_ARCHITECTURE.md`'s migration-010 plan) -- not part of this deployment.

## Storage Upload Verification

Not performed against a hosted Render deployment this session (no public URL yet). Already verified
against the real bucket at the service layer in a prior session (`docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md`,
`scripts/verify-real-storage.ts`, 9/9 checks).

## Marketplace Verification

Not performed against a hosted deployment this session.

## Automated Observation Verification

Not performed against a hosted deployment this session. No computer-vision pathway exists in this
codebase to test (confirmed by reading `src/domain/`/`src/server/` -- population events and physical
counts are manually entered/recorded, with an explicit separation between estimated and authoritative
counts already enforced by the append-only ledger design; nothing resembling an automated
sensor-driven observation pipeline was found, so nothing was exercised or fabricated here).

## Render Runtime Logs

Not available -- no service has been created yet.

## Free Instance Limitations

Once deployed on Render's free tier, the service will sleep after a period of inactivity. **The
first request after inactivity may be slower while the service starts.** This is expected and
acceptable for hosted product testing; do not implement keep-alive polling to defeat it. This is not
acceptable for a final production launch, which would need at minimum a paid always-on plan.

## Test Data Created

None yet -- no hosted deployment exists. Prior sessions' staging test data (clearly tagged, e.g.
"Test A"/"Test B"/"Storage Verify A/B" organizations per `docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md`)
remains in the Supabase staging project from earlier verification work, unrelated to this task.

## CI Status

`.github/workflows/foundation.yml` exists and, per `docs/POST_AUDIT_PUSH_HANDOFF.md`, has run
successfully on prior pushes (run #1 confirmed green by the founder). This session did not push any
commits yet (see "Git Changes"), so no new CI run has been triggered by this session's work.

## Production Differences

This free hosted-testing Render deployment differs from a real production environment in several
ways, matching the task brief's own framing:
1. **Free compute tier** -- sleeps on inactivity, no guaranteed uptime SLA, shared/limited resources.
2. **No custom domain** -- served from `*.onrender.com`, not a branded domain.
3. **No restore rehearsal performed** -- per `docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md`, a logical
   backup was taken and structurally validated but never actually restored into a fresh database.
4. **No real email delivery** -- password reset/invitation emails are logged only (`DevMailer`), not
   actually sent, per `docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md`.
5. **PostGIS not enabled** on the staging project -- spatial UI works against PGlite locally but has
   not been proven against real PostGIS-backed queries in hosted Postgres.
6. **No login rate limiting beyond existing lockout** and no telemetry/PostGIS scale testing has been
   performed (three sessions running, per `docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md`).
7. **Storage service-role key rotation status is unconfirmed** -- see Security Findings.

None of these are blockers for hosted *testing* (the explicit goal of this task); they are the
reasons this is testing infrastructure, not launch infrastructure.

## Security Findings

**Unresolved secret-rotation concern -- flagged per this task's explicit instruction, not resolved
here.** `docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md` records that the Supabase Storage
`SUPABASE_SERVICE_ROLE_KEY` was pasted directly into a chat session (not provisioned via a scoped
credential channel) and recommends rotating it "out of caution." No document in this repository
confirms that rotation was actually performed, and no tool in this session's environment can query
or rotate a Supabase project's service-role key directly. Per this task's explicit "CRITICAL SECRET
RULE," this session did not read, print, or configure that secret's value anywhere, and recommends
the founder **rotate `SUPABASE_SERVICE_ROLE_KEY` in the Supabase dashboard (Project Settings ->
API) before pasting a value into Render's environment tab**, then update `.env.staging.local`
locally to match. This is the one open item blocking a fully clean "known-good credential" claim for
this deployment.

The Supabase database/runtime role password (`DATABASE_URL`'s credential) has no equivalent
documented exposure incident -- `docs/POSTGRESQL_STAGING_HANDOFF.md` only contains a routine
"rotate periodically" recommendation, not a record of an actual exposure event. No rotation is
required for that credential specifically before this deployment, though routine rotation remains
good practice.

No other new security findings this session. Cookie security, RLS, role model, and health-endpoint
information disclosure were all reviewed and found already correct (see relevant sections above) --
no weakening was introduced or required to make deployment work.

## Bugs Found

None found in this session's own work (typecheck/lint/build/test/audit all clean, matching or
exceeding the documented baseline). The `next start --hostname 127.0.0.1` localhost-binding issue
(see "Start Command") is a genuine pre-existing deployment-blocking gap, not a bug in the
application's own logic -- it was correct for the environments the app had been run in until now
(local dev/production-build smoke tests) and simply had never been exercised against an external
host before.

## UX Findings

None assessed this session -- no hosted browser journey was performed (see "Manual Farmer Journey").

## CI Status

See above.

## Ready for Founder Testing

**NO.**

Everything up to the point of needing an actual Render account is complete and verified: the
repository is deployment-ready (clean git state at the expected commit, build/test/lint/typecheck/
audit all green and matching baseline), the runtime-binding blocker is fixed
(`start:render`), a `render.yaml` blueprint is prepared with no secret values, and the exact
environment-variable checklist is documented above. What remains requires either the founder's
Render account or explicit confirmation to proceed with tooling this session does not have access
to.

## MANUAL RENDER AUTHORIZATION REQUIRED

This session has no Render CLI, no Render MCP tool, and no browser access to the Render dashboard.
The founder must perform these exact steps:

1. **Rotate `SUPABASE_SERVICE_ROLE_KEY` first** (Supabase dashboard -> Project Settings -> API ->
   regenerate the `service_role`/secret key for project `upllftxmmlrojewlptkv`), since its exposure
   history was never confirmed remediated (see Security Findings). Update the value used in step 5
   below to the new key.
2. Go to https://dashboard.render.com, sign in, and connect the GitHub account/organization that
   owns `RM-Olasunkanmi/Crestlivestock` (grant Render repository access if prompted).
3. Create a **New Web Service**, select the `RM-Olasunkanmi/Crestlivestock` repository, branch
   `main`. If Render detects `render.yaml` (committed in this session, see "Git Changes"), it can
   pre-fill build/start commands and non-secret env vars from it -- confirm the values match this
   document (build: `npm ci && npm run build`; start: `npm run start:render`; health check:
   `/api/health`; plan: Free; region: Frankfurt).
4. Confirm/set: service name `crest-livestock-staging`; runtime Node; auto-deploy on for `main`.
5. In the Environment tab, add the 8 REQUIRED variables listed in "Environment Variables" above,
   using the rotated storage key from step 1 and a freshly generated `SESSION_SECRET` (e.g.
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` run locally --
   never reuse `.env.local`'s development placeholder). Do **not** add
   `MIGRATION_DATABASE_URL`/`RUNTIME_ROLE_PASSWORD`/`TEST_DATABASE_URL`/`RUNTIME_DATABASE_URL`/any
   `CREST_DEMO_MODE`/PGlite variable.
6. Deploy. Watch the build log for the exact sequence in "Build Command"/"Start Command" above.
7. Once live, report the assigned `https://*.onrender.com` URL back so this session (or a follow-up
   session) can complete Phases 12-21 of the deployment brief (health/login/journey/multi-species/
   multi-farm/spatial/storage/marketplace/log-review verification) against the real public URL.

Until these steps are done by the founder, no further phase of this deployment can be completed --
this is a hard boundary (Render account authorization), not a task left undone by choice.

## Exact Next Task

Founder completes the 7 manual steps above (especially step 1, the key rotation, and step 5, secret
entry). Once the public URL is live, resume at Phase 12 (basic hosted smoke test: `/api/health`,
`/login`, `/`) through Phase 21 (log review) of the original deployment brief, using the exact
environment-variable and configuration facts recorded in this document so nothing needs
re-discovering.
