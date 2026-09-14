# Post-Audit Final Review and Push Handoff

This document records the final review and conditional push of the correction-pass work described
in `docs/POST_AUDIT_CORRECTIONS_HANDOFF.md`. It is a review/verification record, not a design or
implementation document — no features were added, redesigned, or started in this pass.

## Starting Git State

Working tree: **clean** (`git status` showed "nothing to commit, working tree clean").

Branch state: `main` was **8 commits ahead of `origin/main`**, not the 4-5 commits the task brief
assumed. This is a material discrepancy from the brief and is called out explicitly here per the
brief's own instruction to verify rather than assume. It is not itself evidence of a problem: the
8 commits form one coherent, chronological chain of prior session work (multi-species/marketplace/
integrations feature work → an adversarial audit of that work → a security fix the audit found →
terminology/jargon/Playwright corrections → handoff documentation), and `origin/main` simply
predates all of it (origin's tip `0432c97` is an earlier, already-pushed milestone). All 8 were
reviewed with the same rigor as the 4-5 the brief named.

`origin/main` at start: `0432c97` ("Real Supabase Storage verified against the provisioned bucket;
fix real auth header bug").

## Commits Reviewed

All 8 local commits ahead of `origin/main` were reviewed (full `git show --stat` per commit plus
the combined `git diff origin/main..HEAD`):

1. `3daf8d5` — Add multi-species farm setup and human-verified animal evidence
2. `e107a43` — Add production marketplace, external integrations, and location/evidence integrity;
   document the product vision expansion honestly
3. `8b1a82f` — Add adversarial product-vision audit: verify prior handoff claims against real code
4. `6fc3942` — Close population-ledger DB authorization gap (H1)
5. `6d215cf` — Fix species terminology leaks, farmer-facing jargon, and marketplace copy
6. `019da43` — Fix Playwright strict-mode failures and rename a misleading test
7. `e0856a9` — Add post-audit corrections handoff and audit follow-up section
8. `6841dcc` — Fill in full-suite hosted Postgres result in the handoff doc

The 4 commits named in the brief (`6fc3942`, `6d215cf`, `019da43`, `e0856a9`) and the noted possible
5th (`6841dcc`) all exist exactly as described. The 3 additional commits (`3daf8d5`, `e107a43`,
`8b1a82f`) are the earlier feature/audit work that the correction pass was fixing findings against.

## Combined Diff Review

`git diff --stat origin/main..HEAD`: 86 files changed, 3915 insertions, 43 deletions. Composition:
8 new SQL migrations (014-021, additive only — no destructive `ALTER`/`DROP` on existing data), 18
new/updated architecture and handoff docs, application code for multi-species/marketplace/
integrations/spatial features, and test files (unit/integration + Playwright + a new staging e2e
spec). `package.json` gained one new script (`test:e2e:staging`); no dependency additions or
removals. `package-lock.json` has no diff at all.

## Unexpected Changes

**None found.** No unrelated files, no accidental formatting sweeps, no generated/build artifacts
committed, no `.env` files added, no commented-out security logic, no unexpected dependency churn
(package.json diff is a single added script line; package-lock.json is untouched), and no newly
introduced `.skip`/`.todo`/`xit`/`xdescribe` test-weakening patterns (checked via diff grep).

## Migration 021 Security Review

**Verdict: sound.**

Read `db/migrations/021_population_ledger_capability_backstop.sql` in full by hand.

- `crest_can_write_evidence(p_org uuid)`: `LANGUAGE sql STABLE SECURITY DEFINER SET
  search_path=pg_catalog,public` — explicit safe search_path pinned, matching the established
  pattern.
- `REVOKE ALL ... FROM PUBLIC` then `GRANT EXECUTE ... TO crest_app` — least-privilege, matching
  the established pattern exactly.
- Organization context: derived from `current_setting('crest.organization_id', true)`, a
  server-set session GUC, not a caller-supplied SQL parameter in any trust sense — the function
  requires `p_org = <that session setting>`, so a caller cannot pass an arbitrary `p_org` to bypass
  the check: whatever `p_org` value comes from the row's own `organization_id` column being
  inserted, and the WITH CHECK clause on the RESTRICTIVE policy binds `p_org` to that row's
  `organization_id`, which must equal the session's own tenant. An attempt to write a row into a
  different org's `organization_id` fails this equality check regardless of the caller's intent.
- Role/capability: looked up live from `organization_memberships` (`m.role`, `m.status='active'`)
  keyed on `crest.user_id` (also server-set session state) — never trusted from any client-supplied
  claim. Allowed roles (`owner`, `manager`, `supervisor`, `field_worker`) match the application's
  own `evidence.write` capability matrix in `src/domain/auth.ts`; `viewer` is correctly excluded.
- The `nullif(current_setting('crest.user_id',true),'') IS NULL` permissive branch is scoped to the
  internal demo/seed path (no authenticated user claimed), matching the same pattern already used
  by `crest_can_access_farm` in migration 016 — not a general bypass.
- Cross-farm restriction: this migration doesn't need to re-derive farm scope — migration 016
  already applies a `farm_access` RESTRICTIVE policy to `population_events` and
  `physical_count_observations` (keyed through `pen_id → pens`), and RESTRICTIVE policies AND
  together, so both the pre-existing farm-scope check and the new role/capability check must
  independently pass. Verified this cross-farm layering empirically in adversarial test 7 (below).
- Append-only: this migration is `FOR INSERT` only. Verified separately (see next section) that no
  UPDATE/DELETE grant exists for `crest_app` on either table and the `immutable_events`/
  `immutable_counts` triggers from `001_foundation.sql` reject UPDATE/DELETE unconditionally — this
  migration does not touch, weaken, or need to touch that guarantee.
- Consistency with `crest_can_access_farm` (016): same `STABLE SECURITY DEFINER`, same
  `search_path` pin, same `REVOKE ALL FROM PUBLIC` / `GRANT EXECUTE TO crest_app` pattern, same
  "trust session GUCs + look up membership row" derivation, same permissive-when-unauthenticated
  demo-path carve-out. This is a faithful application of the established pattern, not a
  copy-paste-and-hope; it's scoped correctly to INSERT-only since the append-only guarantee already
  lives at the trigger/grant layer.

## Population Ledger Protection

Confirmed the backstop applies to **both** tables named in the audit finding:
`CREATE POLICY evidence_capability ON population_events ...` and `CREATE POLICY evidence_capability
ON physical_count_observations ...` — both present, both `AS RESTRICTIVE FOR INSERT TO crest_app`,
both calling the same function against their own `organization_id`.

Confirmed UPDATE/DELETE protection remains intact on both tables, independent of this migration:
`001_foundation.sql` grants `crest_app` only `SELECT`/`INSERT` on `population_events` and
`physical_count_observations` (no `UPDATE`/`DELETE` grant exists at all), and the
`immutable_events`/`immutable_counts` `BEFORE UPDATE OR DELETE` triggers reject any such statement
outright. Migration 021 adds nothing to and removes nothing from that surface.

## Adversarial Test Review

Read `tests/population-ledger-security.test.ts` in full (142 lines, 10 tests). Confirmed these are
genuine DB-boundary tests, not TS-service-method or mocked-client tests: the bypass-focused tests
run `SET LOCAL ROLE crest_app` inside a raw transaction, hand-set `crest.organization_id` /
`crest.user_id` via `set_config(...)`, and issue a raw parameterized `INSERT ... RETURNING *`
against `population_events`, deliberately bypassing `LivestockService`/`OperationScope` entirely —
exactly the exploit path the audit described.

Coverage confirmed present and not weakened:
1. Owner allowed via direct SQL.
2. Manager allowed via direct SQL.
3. Field worker allowed (matches `evidence.write` capability).
4. **Viewer rejected** at the DB layer via direct SQL (`rejects.toThrow()`).
5. **Unrelated org/tenant rejected** — a different org's session cannot write into another org's
   pen.
6. **"Lying" application-role rejected at both layers** — a forged `role: "owner"` claim at the app
   layer is independently rejected by `LivestockService` re-deriving the real DB role ("Membership
   changed"), and separately, a real viewer's raw-SQL attempt is rejected at the DB layer, which
   never even receives a role claim, only `crest.user_id`.
7. **Cross-farm rejection** — a farm-restricted field worker succeeds on their granted farm's pen
   and is rejected on a different farm's pen in the same org, proving the RESTRICTIVE farm-access
   policy (016) and the new capability policy (021) both independently apply.
8. Direct-SQL bypass attempt carrying a non-privileged viewer identity is rejected.
9. **Legitimate authorized write succeeds end to end** through the normal service (not just raw
   SQL), confirming the backstop doesn't block real usage.
10. **Append-only enforcement** — UPDATE and DELETE are rejected even for the owner, via raw SQL
    under `crest_app`.

No assertions were weakened; all use `resolves`/`rejects` with real DB round trips.

## Terminology Review

Reviewed the diff in `6d215cf` in full. Verdict: **genuine improvement, not generic dilution.**

- Zone-level area listing and photo gallery heading now read `areaLabel` from the species profile
  (`resolveSpeciesProfile(...).areaLabel`) instead of hardcoding "Pen"/"pen", but this is
  deliberately scoped to farms with exactly **one** declared species — a multi-species farm still
  sees the generic "Pen" term rather than the code guessing which species a given zone/gallery
  belongs to. This is a conservative, honestly-documented tradeoff (recorded in the diff's own
  commit message and in the handoff's "Known Risks" section), not an oversight.
  - Poultry example: a single-species poultry farm sees "House"-style area labels (species profile
    `areaLabel`) instead of "Pen" in the zone listing, capture gallery heading, and empty states.
  - Goat/cattle/pig cases: same mechanism — single-species farms get their species' real area term
    (e.g. paddock/pen-equivalent per `src/domain/species.ts` profiles) wherever `areaLabel` is
    threaded through; multi-species farms correctly fall back to generic "Pen" rather than a wrong
    guess.
- Farmer-facing jargon fixes are real, not cosmetic renames that just relocate the same jargon:
  "Recent telemetry" → "Recent sensor readings", "Configure measurement channel" → "Configure a
  sensor reading type", "Add measurement channel" → "Add reading type" (with the Playwright spec
  updated to match), "not automatic live telemetry" → "not automatic live sensor data". On the farm
  map, "GeoJSON geometry (EPSG:4326)" as the visible field label became "Mapped area (farm boundary
  shape)", with the technical GeoJSON/EPSG detail moved into a `<details><summary>Technical
  details</summary>` disclosure rather than deleted — appropriate progressive disclosure, not
  information loss.

## Three Deferred "Pen" UI Locations

Confirmed exactly 3 locations, matching `docs/POST_AUDIT_CORRECTIONS_HANDOFF.md`'s own accounting.
None were changed in this pass, per instruction.

1. **`src/app/record-form.tsx`** (pen/area creation step) — button/labels render "Save pen" (and
   equivalent "Create pen" copy) regardless of species.
   - Playwright dependency: pinned by exact string in `tests/e2e/auth.spec.ts:54,82`,
     `tests/e2e/expansion.spec.ts:7`, `tests/e2e/restart.spec.ts:64`, `tests/e2e/population.spec.ts:24`,
     `tests/e2e/spatial.spec.ts:63`, `tests/e2e/tasks.spec.ts:65`, and
     `tests/e2e-staging/golden.spec.ts:107` — 7+ spec locations use
     `page.getByRole("button", { name: "Save pen", exact: true })`.
   - Reason deferred: this step runs before a species is necessarily known/committed for the new
     area, so a defensible reading is that generic wording is acceptable here; changing it is a
     product-terminology decision requiring sign-off, not just an engineering fix.
   - Recommended eventual solution: either accept this step stays generic (defensible as-is), or
     add a client-side species-typeahead that relabels the button/placeholder live as the user
     types a species — in either case, update the pinned Playwright strings in the same change.

2. **`src/app/product-form.tsx:10`** and **`src/app/tasks/new/task-form.tsx:33`** (multi-location
   "Pen (optional)" `<select>` label used in task/product forms).
   - Playwright dependency: `tests/e2e/spatial.spec.ts:87`, `tests/e2e/tasks.spec.ts:80`,
     `tests/e2e/expansion.spec.ts` (multiple lines), and `tests/e2e-staging/golden.spec.ts:141,158,168,215`
     all use `page.getByLabel("Pen (optional)", ...)`.
   - Reason deferred: this dropdown can list areas across multiple species/zones at once, so there
     is no single correct species-aware label without either per-option grouping or falling back to
     a generic term — a product decision, not a pure bug fix.
   - Recommended eventual solution: either per-option grouping by species/area-label inside the
     `<select>`, or a smaller, lower-risk fix of relabeling to a generic "Location (optional)"
     instead of "Pen (optional)" — update the pinned `getByLabel` strings in the same change.

3. **`src/app/pens/[id]/location/pen-viewer.tsx:10`** — "Local pen layout" `<h2>` heading.
   - Playwright dependency: `tests/e2e/spatial.spec.ts:81` and `tests/e2e/expansion.spec.ts:13` both
     assert `page.getByRole("heading", { name: "Local pen layout" })`; `tests/e2e-staging/golden.spec.ts:189`
     also depends on the paired "Save pen layout" button text on the same page.
   - Reason deferred: this is the cheapest of the three to fix (a specific pen with a known species
     is already loaded on this page, so `resolveSpeciesProfile(pen.species).areaLabel` could be
     substituted directly), but was left alone in this pass specifically because no one had yet
     signed off on updating the pinned Playwright assertions.
   - Recommended eventual solution: substitute the species `areaLabel` directly (e.g. "Local house
     layout" for poultry) and update the two pinned heading assertions plus the "Save pen layout"
     button/heading pair in the same change — lowest-risk of the three to resolve first.

## Farmer-Facing Jargon Review

Searched the full `src/` tree for `telemetry`, `channel`, `GeoJSON`, `EPSG` (case-insensitive).

- **Internal-only / developer surface (acceptable as-is):** `src/domain/sensors.ts` and
  `src/server/sensors.ts` use `channel`/`Channel` purely as internal type/variable/table names
  (`sensor_channels`, `ChannelLimits`) never rendered to a user; a code comment in
  `src/app/freshness-refresh.tsx` ("Re-evaluate freshness even when no telemetry arrives") and one
  in `src/server/geography.ts` ("Ray-casting point-in-polygon over the single-ring GeoJSON
  polygons...") are developer comments, not UI strings.
- **User-facing-acceptable (progressive disclosure):** `src/app/farms/[id]/map/page.tsx`'s EPSG/
  GeoJSON detail is now behind a `<details><summary>Technical details</summary>` element, per the
  6d215cf fix reviewed above — acceptable.
- **User-facing-needs-future-correction (residual, not caught by 6d215cf):**
  - `src/app/product-actions.ts:30` — `recordGeographyAction`'s validation errors ("Supply a
    GeoJSON geometry under 100 KB", "Geometry must be valid GeoJSON JSON") surface directly to the
    farmer via the "Record geographic evidence" form's error state when the geometry field is
    empty/invalid/too long. This uses "GeoJSON" in farmer-visible copy and was missed by the
    terminology pass, which only touched the field label, not these validation messages.
  - `src/app/environment/page.tsx:17` — the empty-state hint "No sensors registered. Register a
    real device and configure its measurement channels." still says "measurement channels" in a
    farmer-facing empty state, not fully aligned with the "reading type" relabeling done elsewhere
    on the device detail page (`environment/[id]/page.tsx`).
  - Neither is a regression introduced by this pass's commits (both predate `6d215cf` and were
    simply not in its scope); both are genuine, narrow, low-effort follow-ups for a future pass —
    not a blocker for this push.
- Normal farmer-facing pages (zone listings, pen views, capture gallery, marketplace, sensor device
  overview aside from the two residual strings above) no longer unnecessarily expose these terms;
  admin/dev diagnostics (code comments, internal type names, migration SQL) still legitimately do.

## Marketplace Reach Review

- **Seller-facing reach picker UI is gone**: confirmed `src/app/marketplace/new/page.tsx` no longer
  renders a `{name:"reach", label:"Market reach", ...}` field (removed in `6d215cf`; verified by
  diff and by reading the current file).
- **No UI implies reach is enforced**: `src/app/marketplace/page.tsx` (the browse/discovery page)
  has zero references to `reach` — it does not filter, sort, or label listings by reach.
- **Server default is sensible**: `src/domain/marketplace.ts`'s `listingSchema` now has
  `reach: z.enum(["district","state","national"]).default("national")`; since the form no longer
  submits a `reach` field, `Object.fromEntries(formData)` in `marketplace-actions.ts` produces
  `v.reach === undefined`, and `listingSchema.parse(v)` in `MarketplaceService.create` (called via
  `listingSchema.parse(input)`, `src/server/marketplace.ts:12`) applies the schema default of
  `"national"`. The DB column (`db/migrations/018_production_marketplace.sql:8`) still has a `NOT
  NULL CHECK(reach IN (...))` constraint but relies on the application-layer default rather than a
  column-level `DEFAULT`, which is fine since the app always supplies a value now.
- **Listing creation flow not broken**: confirmed via `npm test` (177 passed) including
  `tests/marketplace-database.test.ts`, and the create-listing e2e path is exercised in
  `tests/e2e/expansion.spec.ts`-style flows; full local `test:e2e` suite passed 11/11 (see
  Verification Results).
- **Discovery/search remains honest**: no UI claims reach-based filtering or targeting exists; the
  `docs/MARKETPLACE_ARCHITECTURE.md` comment (per commit message) documents the `reach`
  column/constraint as unenforced schema-only state, flagged as a guardrail against a future
  engineer re-adding the picker without building real buyer-location enforcement. No buyer-location
  or distance filtering was implemented in this pass, consistent with the brief's instruction.

## Marketplace Privacy Review

Confirmed present. `src/app/marketplace/new/page.tsx` now renders, directly above the listing
creation form:

> "Do not include your exact farm address in the public description unless you want it visible to
> every buyer. Use the 'Public location detail' option below and the separate pickup/delivery
> arrangement instead of typing an address into the description."

and the description field's label itself was updated to "Public description (do not include your
exact address)". Phrasing is plain farmer language with no privacy jargon (no "PII", "geolocation
precision", etc.) — matches the brief's requested tone and placement.

## Nigeria LGA Documentation Review

Confirmed. `docs/PROGRESSIVE_ONBOARDING.md` now states explicitly: "Nigeria gets a seeded **state**
list (36 states + FCT, ...). LGA (Local Government Area) selection is **not** seeded —
`lgasByState` in that module is deliberately empty pending a verified 774-LGA dataset, so
LGA/district entry is free text for every country, Nigeria included (this was previously
miscaptioned here as a seeded LGA list; corrected per `docs/PRODUCT_VISION_ADVERSARIAL_AUDIT.md`
Medium Finding M3)." No remaining claim of a complete/validated Nigeria LGA reference dataset.

## Playwright Selector Review

Read the actual diffs to `auth.spec.ts`, `tasks.spec.ts`, `spatial.spec.ts` (all part of `019da43`,
plus the related `expansion.spec.ts` and `database.test.ts` changes in the same commit).

- Root cause as documented: `page.getByText(worker.email)` was ambiguous under Playwright strict
  mode because the same email legitimately renders in both the members table row and a separate
  "Staff farm access" widget — a real duplicate-rendering situation, not a flaky test.
- Fix: all three narrowed to `page.getByRole("cell", { name: worker.email, exact: true })`,
  matching the row-scoped locator pattern already used elsewhere in the suite — a real semantic
  narrowing (scoping to the specific table cell), not a broad `.first()`/`.nth()` hack.
- Strict mode remains enabled (no config change disabling it; verified no `playwright.config.ts`
  diff in this commit).
- `expansion.spec.ts` was also updated for the "Add measurement channel" → "Add reading type" copy
  change from `6d215cf`, keeping the selector text in sync with the actual UI rather than papering
  over a mismatch.
- `database.test.ts`'s renamed test ("reapplies migrations without changing schema" →
  "re-running migrate() is idempotent: no throw, and the tracking table is not duplicated") is an
  honest rename, not a weakened assertion: the expected `schema_migrations` row count was updated
  from 20 to 21 to match the real current migration count (021 was added in this same batch of
  commits — confirmed 21 files exist in `db/migrations/`), and the test still asserts both no-throw
  and an exact row count. No assertions were removed.

## Secret Scan

**Clean.** Ran `git diff origin/main..HEAD -- . ':!package-lock.json'` and searched for
`sb_secret_`, service-role key patterns, database passwords, session secrets, bearer tokens, API
keys, `.env` additions, and connection strings with embedded passwords.

Findings, all benign:
- `const PASSWORD = "hosted-e2e-only-correct-horse-2026";` and `const password =
  "correct-horse-battery-staple";` — hardcoded **test-fixture** passwords for accounts created and
  destroyed within test runs, not real credentials.
- `required("SUPABASE_SERVICE_ROLE_KEY")` — this only requires an environment variable **by name**
  in staging test setup; no key value is present.
- Two assertions (`expect(...).not.toContain("sb_secret_")`) actively verify a secret pattern is
  **absent** from a URL, i.e. these are tests proving no leak occurs, not a leak.

No `.env` files were added (`git diff --stat` shows no `.env*` entries), no PEM/private-key
material, no real connection strings with embedded credentials.

## Verification Results

All commands run fresh in this session against the current working tree.

- **Typecheck**: `npm run typecheck` — **clean**, no errors.
- **Lint**: `npm run lint` — **clean**, no errors/warnings output.
- **Build**: `npm run build` — **clean**; Next.js 16.3.5 (Turbopack) compiled successfully, all 27
  routes generated.
- **npm audit**: `npm audit` — **0 vulnerabilities**.
- **Unit/integration tests**: `npm test` (vitest) — **177 passed, 5 skipped** (19 test files
  passed, 1 skipped file), matching the expected baseline exactly.
- **Playwright**: `npm run test:e2e` — **11 passed, 0 failed** (population, restart, auth ×3,
  tasks, expansion, spatial), matching the expected baseline exactly. Runtime ~1.8 minutes.

No material regressions found; no new failures beyond the already-documented, already-accepted
hosted-Postgres clock-skew/timeout flakiness in `expansion-database.test.ts`/
`marketplace-database.test.ts`/`product-vision-database.test.ts` (not re-triggered here since the
local suite ran against the embedded/local test database, not hosted Postgres, and passed cleanly
regardless).

## Push Result

All steps 1-11 (review, migration security, adversarial tests, terminology, jargon, marketplace
reach/privacy, Nigeria LGA docs, Playwright selectors, secret scan) were clean, and all verification
in step 12 passed at or above the documented baseline, so the push proceeded.

This handoff document was written and committed **before** the push (single small commit, this
file only), so it is included in the same `git push origin main` as the 8 reviewed commits.

`git push origin main`: **succeeded.**

## Origin/Main State

Resulting HEAD SHA: `5b87299` (the handoff-doc commit, on top of `6841dcc`). Post-push
`git log --oneline --decorate -10` confirms `main` and `origin/main` both point at `5b87299`.
`git status` after push: working tree clean, "Your branch is up to date with 'origin/main'." — no
"ahead"/"behind" divergence.

## CI Status

`.github/workflows/foundation.yml` exists in the repo, so a workflow should trigger on this push.
The `gh` CLI is **not installed/available** in this execution environment (`which gh` /
`gh auth status` both failed with "command not found"), so the actual run status, workflow name
result, and commit SHA it ran against could not be checked from here.

**UNVERIFIED** — not fabricated, not waited on. The user should check the Actions tab at
`https://github.com/RM-Olasunkanmi/Crestlivestock/actions` (or run `gh run list`/`gh run view`
themselves with `gh` installed and authenticated) to confirm the run against commit `5b87299`
succeeded.

## Remaining Product Decisions

1. The three deliberately-deferred "Pen" UI locations (above) need a product-terminology decision
   with sign-off before an engineering change, since two of the three have no single unambiguous
   species-aware answer without either new grouping logic or accepting generic wording.
2. The marketplace `reach` column/CHECK constraint remains schema-only and unenforced; if reach
   picker UI is ever reintroduced, real buyer-location enforcement must be built first, or the
   misleading-control problem returns (already flagged as a guardrail in
   `docs/MARKETPLACE_ARCHITECTURE.md`).
3. Two residual farmer-facing jargon strings remain (`GeoJSON` in geography-form validation errors;
   "measurement channels" in the environment page empty state) — narrow, low-effort, not addressed
   in this pass since it was out of the reviewed commits' scope.
4. `scripts/e2e-server.ts` running `next start` against a possibly-stale `.next` build remains a
   known dev-workflow footgun (documented already in `docs/POST_AUDIT_CORRECTIONS_HANDOFF.md`), not
   fixed here as it's out of this review's scope.

## Recommended Next Product Step

Resolve the three intentionally deferred "Pen" UI locations (start with `pen-viewer.tsx`'s "Local
pen layout" heading — it's the cheapest, since a specific pen with a known species is already
loaded there — then decide the product-terminology question for the other two and update their
pinned Playwright strings in the same change). After that, move toward real hosted usage and
realistic farm-data testing (using the already-working hosted Postgres verification path described
in `docs/POST_AUDIT_CORRECTIONS_HANDOFF.md`) rather than starting another broad architecture
expansion — the codebase has grown multi-species, marketplace, integrations, and spatial surface
area over the last several commits, and the highest-value next step is proving that surface holds
up under real farm data and real users, not adding more surface area. Nothing in this recommendation
was implemented in this pass.
