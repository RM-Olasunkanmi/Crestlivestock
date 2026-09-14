# External integration framework

Status: **WORKING** at the contract/ingestion level against fixtures; **no live third-party
connection has ever been made** (no real Survey123 or Crest Track credentials exist in this
environment). Treat "live sync" claims anywhere else as false until proven otherwise.

## Model

`src/domain/integrations.ts` defines a normalized `IncomingEnvelope`: `version`,
`externalEventId`, `eventType` (`field_observation`, `inspection`, `location`,
`asset_observation`, `tracking_event`), `occurredAt`, `farmExternalReference`,
`areaExternalReference`, `note`, optional WGS84 `location` with optional accuracy, `attachments`,
and `provenance` (`provider`, `adapterVersion`, `externalRecordReference`). Provider-specific
payloads are converted to this envelope by an `IntegrationAdapter.normalize()` — provider quirks
live only in the adapter, never scattered through ingestion code.

`src/server/integrations.ts` (`IntegrationService`, tables in migration
`019_integration_inbox.sql`) provides:

- `register` — create an `integration_sources` row per organization/provider connection.
- `mapFarm` — explicit external-farm-reference → internal `farm_id` mapping; submissions for an
  unmapped external farm are rejected outright (`accept` throws "Map this external farm before
  accepting submissions").
- `accept` — validates the envelope, hashes the payload, and inserts into `integration_inbox`
  inside an advisory-locked transaction keyed on `source:externalEventId`. A retried event with an
  identical payload hash is a no-op returning the same row id; a retried event with a *different*
  payload throws "External event ID reused with different evidence" rather than silently
  overwriting. This is real idempotency, not a TODO.
- `verifyIntegrationSignature` — HMAC-SHA256 over `sourceId.timestamp.body`, constant-time
  compared, with a 5-minute timestamp replay window and a secret-name convention
  (`CREST_INTEGRATION_SECRET_<id>`) so raw secrets are never stored in the database.

`/api/integrations/[sourceId]` is the inbound HTTP endpoint; `/integrations` is the
organization-facing management screen.

## What is NOT implemented / NOT verified

- No adapter has ever received a real payload from ArcGIS/Survey123 or a real Crest Track
  service. Everything is tested against hand-written fixtures (`tests/integrations.test.ts`).
  **UNVERIFIED / EXPERIMENTAL** as a live integration; **WORKING** as a contract + ingestion
  pipeline.
- Secret storage is a naming convention pointing at environment configuration
  (`CREST_INTEGRATION_SECRET_<id>`), not a secrets-manager integration. Rotation/revocation
  tooling does not exist. **ARCHITECTURE READY.**
- There is no generic CSV import adapter yet, only the `import`/`api` provider enum values are
  reserved for it. **NOT IMPLEMENTED.**
- Inbound envelopes land in `integration_inbox` as raw normalized JSON; nothing yet promotes an
  inbox row into a first-class field observation/task/animal record automatically. That
  promotion step (inbox → operational record) is **NOT IMPLEMENTED** — by design, so an external
  submission cannot silently become authoritative evidence without an explicit, reviewed step,
  consistent with the same manual-verification principle used for automated animal observations.
