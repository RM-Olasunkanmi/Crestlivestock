# Pen Capture Storage: Design (Not Yet Implemented)

## Current state

`pen_captures` (migration 007) already exists and is fully RLS'd/immutable: `capture_id`,
`organization_id`, `pen_id`, `capture_type` (`photo|panorama|guided_sequence|reconstructed_model`),
`file_reference` (a plain string -- no storage backend claimed or assumed), `captured_at`,
`captured_by_user_id`, `viewpoint`, `notes`. There is no upload endpoint, no storage adapter, and no
UI to create a capture with an actual file yet. This document is the plan for closing that gap once
a real storage backend (this session recommends Supabase Storage, since a Supabase project is the
likely staging database too) is actually provisioned. Nothing here should be built before that
backend exists to test against -- an untestable upload path is worse than an honest "not built yet."

## Interface boundary

Define a narrow interface, not a generic file-storage abstraction:

```ts
// src/server/capture-storage.ts (not yet created)
export interface CaptureStorage {
  // Returns the object key to store as pen_captures.file_reference. Never trust a caller-supplied
  // key; generate it server-side from organizationId/penId/captureId so cross-tenant collisions and
  // path traversal are structurally impossible.
  upload(input: { organizationId: string; penId: string; captureId: string; contentType: string; bytes: Buffer }): Promise<string>;
  // Returns a short-lived, authenticated URL scoped to the caller's organization -- never a public URL.
  resolveViewUrl(fileReference: string, organizationId: string): Promise<string>;
  // Only for a capture that policy allows deleting (see "Deletion policy" below); most captures are
  // append-only evidence exactly like the rest of the ledger and are never deleted.
  delete(fileReference: string, organizationId: string): Promise<void>;
}
```

The application (upload server action, capture detail page) depends only on this interface.
`LivestockService`/a future `CaptureService` must not import a storage SDK directly -- exactly the
same boundary discipline already used for `Database`/`Sql` in `src/server/database.ts`.

## Recommended provider: Supabase Storage

If Supabase is the staging/production database (see `docs/STAGING_SETUP.md`), Supabase Storage is
the natural first implementation: one project, one set of credentials, private buckets with RLS-like
policies keyed on the same `organization_id` model already used everywhere else. A `pg`/`postgres`
driver choice does not lock in Supabase Storage, though -- the interface above is provider-agnostic,
so an S3-compatible implementation is a drop-in replacement if that ever matters.

## Object key structure

`organizationId/penId/captureId.<ext>` -- never a browser-supplied path. The server derives every
segment from data it has already authorized (the same `OperationScope`/capability check that gates
every other write), so a forged or guessed path cannot reach another tenant's bucket prefix even if
bucket-level policy were ever misconfigured (defense in depth, matching this repo's RLS-plus-service
double-enforcement pattern everywhere else).

## Security requirements (non-negotiable, per the original brief)

- Bucket is **private** by default. No public bucket, no public URL, ever, for pen captures --
  they may show private farm interiors.
- All reads go through `resolveViewUrl`, which must itself re-verify the caller's active membership
  in the capture's organization before minting a URL (reuse `OperationScope.scoped`, do not add a
  parallel authorization path).
- Upload validates `contentType` against an allowlist (`image/jpeg`, `image/png`, `image/webp` --
  matching `capture_type` values `photo`/`panorama` for the first version; `guided_sequence` and
  `reconstructed_model` remain schema-ready but out of scope until there is an actual multi-frame or
  reconstruction pipeline to feed them) and enforces a maximum size server-side before ever calling
  the provider (do not rely on the provider's own limit as the only check).
- Never trust a browser-provided storage path/key on write. On delete, only allow it where policy
  explicitly permits (see below), and re-derive the key server-side from the `capture_id`, never
  accept a raw path from the client.
- Object keys are generated server-side (see above), never client-supplied.

## Deletion policy

Pen captures are evidence, matching the ledger/count/reading pattern used everywhere else in this
codebase (`docs/ASTRA_PRODUCT_EXPANSION_HANDOFF.md`: "snapshots, ledger, readings, geo, placements
stay append-only/immutable with explicit corrections"). Default to **no delete UI at all** for a
capture once uploaded; if a genuine mistaken-upload correction path is needed later, model it the
same way economics reversals work -- an explicit new "superseded" marker/event referencing the
original, never an in-place delete -- rather than adding unrestricted delete now. `delete()` exists
in the interface only for orphan/failed-upload cleanup (e.g., the DB insert failed after the storage
write succeeded), not for user-facing "remove this photo."

## Workflow (Phase 14, once storage exists)

`pen -> capture -> upload photo -> attach metadata -> view capture`, matching the existing
`pen_captures` columns exactly: `captured_at` (no future timestamps, same rule as every other
evidence table), `captured_by_user_id` (real session actor, never invented), `capture_type`,
`viewpoint`, `notes`, `pen_id`. No computer vision, no reconstruction, no photogrammetry -- the
schema already reserves `reconstructed_model` as a capture type for a future pipeline that does not
exist yet; do not populate it with fake data.

## What NOT to build yet

- No client-side or server-side "smart" processing (thumbnailing, EXIF stripping-for-privacy,
  compression) until the basic authenticated upload/view path is proven end-to-end -- add these
  as a second pass once the boundary above is real and tested, not speculatively.
- No public sharing links.
- No arbitrary file types -- panorama/guided-sequence/reconstructed-model support stays schema-only
  until a real capture pipeline for them exists.
