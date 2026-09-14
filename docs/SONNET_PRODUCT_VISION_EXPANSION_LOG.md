# Product vision expansion checkpoint log

## Starting checkpoint — 2026-09-14

- Read production, storage/UI, spatial, PostgreSQL handoffs, architecture/domain/authorization/development/database/spatial/capture docs, migrations 001–015 and product routes/services.
- Existing uncommitted work includes PRODUCT_CONSTITUTION (all 22 principles), species profiles, administrative geography and production fixes. Preserve this work; no historical migration edits.
- Baseline: 15 migration files (13 tracked plus existing 014/015); Vitest 144 passed, 5 skipped, 16 files. Historical browser baseline is 11 journeys, not a fresh run.
- Installed Next documentation directory requested by AGENTS.md is absent; follow existing App Router/server-action patterns.
- Decision: retain organization → farm → zone → pen storage, present section/management-area terminology progressively. Build new concepts alongside the existing ledger, never reinterpret historical counts.
- Next: species configuration, optional setup, private management portfolio and staff farm restrictions.

## Farm and evidence milestone

- Added guided optional setup, country-aware location fields, location completion later, management portfolio and farm-access controls. New restrictive RLS follows farm scope through existing operational tables. Existing organization-wide memberships are preserved until explicitly restricted.
- Added group metadata, optional individual registration and species-filtered husbandry/weight records. Registration does not double-count area population. Group-specific inventory and individual movement/life-status accounting are not implemented.
- Automated observations, human review and explicit manager/supervisor mortality approval are separate transactions/domains; approved mortality and its provenance link are atomic and retry-safe. No inference model or simulator in production.
- Migrations 016–017; 157 passed / 5 skipped; typecheck passed. New tests cover minimal setup, multi-species/location persistence, farm restriction, identity/population separation, replay, rejection, verification and explicit mortality.
- Next: production-linked commerce, integration contracts, mapping and truthful handoff.

## Continuation checkpoint — 2026-09-14 (resumed after interruption)

- Found the prior session's work already substantially further than this log recorded: migrations
  018 (production marketplace), 019 (integration inbox) and 020 (location/evidence integrity) were
  present but uncommitted/untracked, along with `src/domain/marketplace.ts`,
  `src/server/marketplace.ts`, `src/domain/integrations.ts`, `src/server/integrations.ts`,
  `/marketplace`, `/marketplace/new`, `/integrations`, `/api/integrations/[sourceId]`,
  `/pens/[id]/observations`, `tests/marketplace-database.test.ts`, `tests/integrations.test.ts`.
  Verified rather than rebuilt: `npx vitest run` → 167 passed / 5 skipped (19 files); `tsc --noEmit`
  clean; `npm run lint` clean; `npm run build` clean (27 routes). Nothing was overwritten.
- Read the code (not just file existence) for the marketplace RLS/public-projection functions
  (`discover_livestock_listings`, `request_livestock_order`, order-transition trigger), the
  automated-observation verification state machine (migration 017), the local-position bounds
  trigger and listing-immutability trigger (migration 020), the HMAC integration signature
  verification and inbox idempotency (`src/server/integrations.ts`), and the progressive setup
  form (`src/app/setup/setup-form.tsx`, `src/app/farm-location-fields.tsx`,
  `src/app/farm-point-form.tsx`) to verify claims before writing docs.
- Wrote the remaining required architecture docs against the real code:
  `MULTI_SPECIES_ARCHITECTURE.md`, `PROGRESSIVE_ONBOARDING.md`,
  `ANIMAL_INTELLIGENCE_ARCHITECTURE.md`, `INTEGRATIONS_ARCHITECTURE.md`,
  `SURVEY123_INTEGRATION.md`, `CREST_TRACK_INTEGRATION.md`, `MARKETPLACE_ARCHITECTURE.md`,
  `MARKETPLACE_PAYMENTS_ARCHITECTURE.md` (payments: not implemented, design only),
  `OFFLINE_AND_SYNC_ARCHITECTURE.md` (not implemented, design only),
  `EDGE_GATEWAY_ARCHITECTURE.md` (not implemented, design only). `PRODUCT_CONSTITUTION.md` already
  existed complete with all 22 principles from the prior session — left as-is.
- Design decision: did not invent an offline queue, edge gateway firmware, payment integration, or
  a live Survey123/Crest Track connection — none of those existed in the prior session's work
  either, and the brief is explicit that faking them is worse than documenting the gap.
- Next: commit the marketplace/integration/location-integrity work plus new docs; write the final
  handoff (`SONNET_PRODUCT_VISION_EXPANSION_HANDOFF.md`) with an honest per-feature status table.
