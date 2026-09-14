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
