# Crest Track integration

Status: **ARCHITECTURE READY / EXPERIMENTAL.** Crest Track is a proposed companion product with
no existing implementation to integrate against. This document defines the contract Crest
Livestock is prepared to accept; it does not claim a working connection.

## Contract

`crestTrackAdapter` (`src/domain/integrations.ts`) is intentionally the identity adapter: it
validates an already-well-formed `IncomingEnvelope` and asserts
`provenance.provider === "crest_track"`. That is a deliberate choice — Crest Track, as a Crest
product, should emit the shared envelope natively rather than needing payload translation the way
a third-party tool like Survey123 does. If Crest Track's actual event shapes turn out to differ
once that product exists, a real adapter (payload → envelope mapping) will need to replace this
pass-through.

### Event types Crest Track may send

The shared envelope's `eventType` enum already covers Crest Track's proposed scope: `location`,
`asset_observation`, `tracking_event`, plus `field_observation`/`inspection` if Crest Track also
captures field data. `attachments` (photo references by external ID + MIME type) covers
photographs; `location` (WGS84 point + optional accuracy) covers device/asset location.

### Authentication

Same mechanism as every provider: `verifyIntegrationSignature` — HMAC-SHA256 over
`sourceId.timestamp.body`, 5-minute replay window, secret held outside the database under
`CREST_INTEGRATION_SECRET_<sourceId>`. Crest Track, being a Crest-controlled product, is the
integration best positioned to implement this correctly end-to-end since both sides can be
built together.

### Idempotency, provenance, organization/farm mapping

Identical to the general integration framework (`docs/INTEGRATIONS_ARCHITECTURE.md`):
`external_event_id` + payload hash dedupe in `integration_inbox`, explicit
`integration_farm_mappings` required before any submission is accepted, and every inbox row
carries `provenance` through to storage.

### Errors / retry

`accept()` throws `DomainError` with a descriptive message for: unmapped farm, provider mismatch,
disabled source, oversized payload (>256KB), and replayed-with-different-payload. A Crest Track
client should treat any 4xx as non-retryable except "unmapped farm" (operator action required) and
retry network/5xx failures with backoff; the `pg_advisory_xact_lock`-guarded idempotency check
makes retries with the same `externalEventId` and payload safe to repeat indefinitely.

## What does not exist

- No Crest Track service exists to integrate with.
- No inbox → operational-record promotion step exists yet (see
  `docs/INTEGRATIONS_ARCHITECTURE.md`) — Crest Track submissions land in `integration_inbox` and
  stop there until that promotion workflow is designed.

**NOT IMPLEMENTED** beyond the shared contract; revisit once Crest Track has a real API surface.
