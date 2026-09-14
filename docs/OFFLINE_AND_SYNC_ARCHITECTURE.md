# Offline and sync architecture

Status: **NOT IMPLEMENTED.** There is no client-side queue, no service worker, no IndexedDB
buffering, and no offline-first rewrite anywhere in this codebase today. Every write in this
product currently requires an active connection at the moment of submission
(`farm-point-form.tsx`'s own copy is explicit: "Saving requires connectivity"). This document is
the pragmatic design the brief asked for, not a changelog of work done.

## Why not now

The brief for this product-vision session was explicit: do not build a fragile giant sync engine
in one session. A half-built offline queue is worse than an honestly-labeled absence of one,
because it invites a farmer to trust data that was never actually saved.

## Workflows that should eventually support queued/offline capture

In rough priority order (matches where connectivity is worst — field work, not office work):

1. Manual observations (`field_observations` via `TaskService.observe`)
2. Physical population counts (`population_events` reconciliation)
3. Mortality records
4. Task status updates
5. Photos (`pen_captures`)
6. Precise location capture (`farm-point-form.tsx`'s "Use My Location")
7. Farm mapping / walk-to-map points (see `docs/EDGE_GATEWAY_ARCHITECTURE.md` for the
   sensor/camera side; this file covers phone/browser field capture)

## Design for a first, small client queue (not yet built)

- A single `IndexedDB` (or, as a much smaller first cut, `localStorage` for short-lived queues)
  store per device holding pending writes as `{clientId, kind, payload, createdAt}`.
- `clientId` is a client-generated UUID that becomes the request's idempotency key — every mutating
  endpoint already used in this codebase accepts a client-supplied `id` and treats a retried
  identical payload as a no-op (see `TaskService.observe`, `IntegrationService.accept`,
  `request_livestock_order`). A queue only needs to *replay* the same request with the same id; it
  does not need new idempotency plumbing on the server.
- On reconnect (a `navigator.onLine` listener plus a periodic retry timer), drain the queue in
  original order, one request at a time, removing an entry only after a confirmed 2xx.
- Surface queue depth to the user ("3 records waiting to sync") rather than hiding it.
- Do not attempt to queue reads, photos above a small size cap, or anything requiring a
  server-computed value the client cannot safely guess (e.g., server-assigned sequence numbers) —
  keep the first version narrow.

## What this is not

This is not a general offline-first application rewrite, not a conflict-resolution/CRDT system,
and not a promise that the whole app works with no connection. Farms with poor connectivity
should see *reduced automation*, not a broken app for records that don't need automation at all —
manual paper-equivalent workflows already require only a single request per record, which keeps
the eventual queue small and tractable.
