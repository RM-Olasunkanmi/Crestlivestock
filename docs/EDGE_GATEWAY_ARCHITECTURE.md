# Edge gateway architecture

Status: **NOT IMPLEMENTED.** No gateway firmware, no local buffering service, and no local
inference runtime exist in this codebase. This is a design document for farms that can afford
Crest sensors/cameras but have unreliable internet, written so hardware/firmware work — which is
explicitly out of scope for this session — has a contract to build against.

## Concept

```
Sensors/Cameras → local Crest Gateway → local queue/storage → optional local inference
                                       → internet unavailable: keep collecting
                                       → connection returns: sync to Crest cloud
```

The gateway is a small always-on device (or existing farm PC/router-class hardware) on the same
local network as Crest sensors/cameras. It is the trust boundary between "things happening on the
farm right now" and "the authoritative Crest cloud record."

## Device identity

Each gateway registers once against `integration_sources` (`provider = 'api'` today; a dedicated
`gateway` provider value is a small, additive migration when this is built) the same way an
external integration does — a per-gateway secret used for HMAC signing
(`verifyIntegrationSignature` in `src/server/integrations.ts` is the exact primitive to reuse), not
a shared farm-wide credential. A compromised gateway should be revocable independently of every
other gateway on the same farm.

## Local buffering

The gateway queues sensor/camera readings and automated-observation candidates locally (disk,
not memory-only) while offline, in the same shape as `IncomingEnvelope`
(`src/domain/integrations.ts`) it will eventually POST. Buffering should have a bounded size with
oldest-first eviction logged, not silent data loss with no trace.

## Event ordering

Preserve device-local capture order per source; do not assume the cloud will receive events in
capture order across restarts or network flaps. `occurred_at` (device clock) and `received_at`
(cloud clock, set server-side) must both be recorded — `IncomingEnvelope` already separates these
concepts at the integration layer, and the same separation applies to gateway sync.

## Retry / duplicate / idempotency handling

Reuse the pattern already proven in `IntegrationService.accept`: a stable per-event id
(gateway-generated, e.g. `gatewayId:localSequence`) plus a payload hash. A retried identical event
is a no-op; a retried event with a changed payload is rejected loudly rather than silently
overwritten. The gateway should retry with exponential backoff and never delete a locally queued
event until the cloud has acknowledged it.

## Clock / timestamps

Gateway devices commonly have inaccurate or drifting local clocks (no GPS/NTP in some rural
deployments). The cloud should record its own `received_at` unconditionally and should be willing
to flag (not reject) an `occurred_at` that is wildly inconsistent with `received_at`, rather than
silently trusting an unverifiable device clock as ground truth.

## Sync security

HMAC-signed requests (as above), TLS in transit, and — because gateways are physically on a farm
and more exposed than a data center — secrets should be rotatable without a firmware update
(a secret stored in gateway-writable config, not baked into a firmware image).

## Firmware / update boundary

Out of scope for this document: this repo has no firmware and does not attempt to define an OTA
update mechanism. That boundary should be owned by whoever builds the actual gateway hardware/OS
image; this document only defines the *data contract* the cloud side expects, matching
`IncomingEnvelope`.

## Local inference boundary

If a gateway ever runs local models (e.g., a lightweight on-device count/activity estimator), its
output should still arrive at the cloud as an `automated_animal_observations` row with
`source = 'camera_vision'` and an honest `model_version`/`confidence`, going through the exact
same human-verification workflow described in `docs/ANIMAL_INTELLIGENCE_ARCHITECTURE.md` — local
inference does not get to skip verification just because it ran closer to the animals.

## Cloud reconciliation

On sync, the cloud should treat gateway submissions exactly like any other integration source —
through `IntegrationService.accept` (or an `automated_animal_observations`-specific ingestion path
if the payload is already a detection) — never through a privileged bypass of tenant scoping or
review workflow.
