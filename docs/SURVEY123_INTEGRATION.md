# Survey123 integration

Status: **ARCHITECTURE READY / EXPERIMENTAL.** Contract-level adapter exists and is tested against
a fixture. No live ArcGIS/Survey123 connection has ever been established — there are no ArcGIS
credentials in this environment. Do not describe this as "connected to Survey123."

## What exists

`survey123Adapter` (`src/domain/integrations.ts`) accepts a Survey123/ArcGIS feature-service-shaped
payload — `eventId`, `occurredAt`, `feature.attributes` (expects `globalid`,
`crest_farm_reference`, optional `crest_area_reference`/`notes`), optional `feature.geometry`
(`x`/`y` with `spatialReference.wkid`, **rejected unless `wkid` is exactly 4326/WGS84** — no silent
reprojection) — and converts it into the common `IncomingEnvelope` as an `inspection` event with
`provenance.provider = "survey123"`.

The code comment is explicit: *"Native webhook delivery must pass through an authenticated
bridge; this adapter does not claim that ArcGIS emits Crest's HMAC headers."* Survey123/ArcGIS
does not natively sign requests the way `verifyIntegrationSignature` expects — a bridge (an
Azure/AWS function, or a small relay service) would need to receive the Survey123 webhook, verify
whatever Esri offers (shared secret in query string, or an authenticated proxy), and re-sign the
forwarded request with Crest's HMAC scheme before it reaches `/api/integrations/[sourceId]`. That
bridge does not exist yet.

## Connect Survey123 (product-facing concept)

The intended farmer/admin-facing flow — "Connect Survey123" as a named integration, pick which
farm each Survey123 project's `crest_farm_reference` maps to — is implemented at the data-model
level (`integration_sources` + `integration_farm_mappings` + `IntegrationService.mapFarm`) and
exposed generically at `/integrations`, but there is no Survey123-specific setup wizard UI yet.

## What would be required to go live (not done)

1. An authenticated bridge/relay translating Survey123's delivery mechanism into a signed Crest
   request (or Crest exposing a raw unsigned endpoint gated purely by a long-lived per-source
   secret in the URL — a security downgrade that should be a deliberate decision, not a default).
2. Real Survey123 form(s) publishing `crest_farm_reference`/`crest_area_reference` attributes.
3. End-to-end testing against an actual ArcGIS Online organization account.

None of this has been attempted. **NOT IMPLEMENTED** beyond the adapter contract.
