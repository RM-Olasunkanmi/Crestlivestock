# Crest Livestock

Crest Livestock is a spatial intelligence platform for livestock farm operations. The goal is to connect operational evidence — population counts, field observations, tasks, and outcomes — to a precise farm location, so decisions made by owners, managers, and field workers are traceable back to the evidence that justified them.

## Product Principles

- Real operational records must survive reload, restart, and user changes.
- Every important record identifies who, where, when, what, and source.
- Expected population and physical observation remain separate.
- Historical evidence is appended or versioned, not silently overwritten.
- Synthetic data is visibly and structurally separate from real-farm data.
- A worker performs tasks in farm language, not GIS language.
- Decisions preserve their original evidence and rule context.
- No veterinary, scientific, financial, or predictive claim is made without validation.

## Current Status

This repository now contains a conventional Next.js / TypeScript application alongside the preserved interactive design prototype. The first persistent slice covers farms, zones, pens, append-only population events, independent physical counts, and explicit reconciliation. PostgreSQL migrations, a development seed, domain/database tests, browser journeys, and CI configuration are included.

The application currently runs only as an explicitly enabled local DEMO. Authentication, memberships, and production authorization remain blocking requirements. See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for setup and [docs/ASTRA_FOUNDATION_HANDOFF.md](docs/ASTRA_FOUNDATION_HANDOFF.md) for verified results and the next engineering task. `docs/CURRENT_STATE.md` and the pre-production audit describe the earlier prototype baseline.

The current milestone is the **Real Operations Foundation Pilot** — building a conventional, tested application foundation that preserves the prototype's validated workflows and visual language, rather than incrementally hardening the generated prototype itself.

## Repository Layout

- `docs/` — product definition, architecture notes, current-state audit, open decisions, and team execution plan.
- `src/app/` — responsive application routes, forms, and server actions.
- `src/domain/` — typed validation and population rules.
- `src/server/` — tenant-scoped services, database adapters, migrations, and seed implementation.
- `db/migrations/` — ordered PostgreSQL schema migrations.
- `tests/` — domain, database/RLS, and browser verification.
- `Spatial livestock intelligence platform-handoff/` — the generated interactive prototype and its handoff materials.
- `ai-product-studio-template/` — a reusable template for AI-assisted product/engineering workflows.

## Key Documents

- [docs/PRODUCT.md](docs/PRODUCT.md) — product principles and target customer profile.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — current vs. proposed architecture.
- [docs/CURRENT_STATE.md](docs/CURRENT_STATE.md) — verified facts about the prototype and blocking gaps for a real farm pilot.
- [docs/OPEN_DECISIONS.md](docs/OPEN_DECISIONS.md) — decisions pending specialist review.
- [docs/TEAM_EXECUTION_PLAN.md](docs/TEAM_EXECUTION_PLAN.md) — execution plan for the current milestone.

## Status

Pre-production foundation. Do not deploy the unauthenticated DEMO as a real-farm application.
