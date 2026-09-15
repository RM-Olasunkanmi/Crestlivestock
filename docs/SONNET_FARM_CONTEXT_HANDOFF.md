# Farm Context Session — Handoff

Session scope: close the gap `docs/SONNET_FULL_UI_UX_REDESIGN_HANDOFF.md` left as its "exact next
task" — Money, Production and Monitoring visually sat inside a selected farm but their underlying
services were organization-wide. No UI redesign, no new product domains (sensors API, Survey123,
Resend, billing, external markets, AI) — all explicitly out of scope and untouched. Builds on
`3ee6f8e` (full UI/UX redesign). **Not committed** — everything below is uncommitted on `main`,
per this session's explicit instruction (report first, no commit/push).

Read `docs/FARM_CONTEXT_ARCHITECTURE.md` first — it's the normative "how this works" doc. This
file is the session's status/handoff summary.

## Verified working (this session, on this machine)

- `npm run typecheck` — clean
- `npm run lint` — clean
- `npm test` — **193 passed, 5 skipped** (up from 188 passed/5 skipped baseline; +5 new tests in
  `tests/farm-context.test.ts`), 23 files
- `npm run build` — succeeds (Next 16.3.5 / Turbopack), all 29 routes still `ƒ (Dynamic)`
- `npm run test:e2e` — **16/16 passed** (up from 15/15 baseline; +1 new
  `tests/e2e/farm-context.spec.ts`, new `farm-context` project in `playwright.config.ts`)
- `npm audit` — 0 vulnerabilities

## 1–16: report against the session brief

1. **Routes classified** — §1 of the architecture doc. Organization-wide: org settings, team,
   org-wide Market, Home's own summary. Farm-scoped with an "All farms" mode: Tasks, Money,
   Production, Monitoring (sensors + animal observations), Map, the Farm/Zone/Pen hierarchy.
2. **Farm-context architecture** — §2–3 of the architecture doc: URL-only scope (path or
   `?farm=`), validated server-side every request via `resolveFarmScope` in
   `src/server/context.ts`.
3. **Economics filtering** — `EconomicsService.overview(cycleId, farmId)` in
   `src/server/economics.ts`; wired into `/economics`.
4. **Production filtering** — `CycleService.list(farmId)` in `src/server/cycles.ts`; wired into
   `/cycles`.
5. **Monitoring filtering** — `SensorService.overview(penId, farmId)` in `src/server/sensors.ts`
   wired into `/environment`; `AnimalIntelligenceService.list(penId, farmId)` in
   `src/server/animal-intelligence.ts` wired into `/monitoring/observations`.
6. **Livestock filtering** — verified already correct (farm/zone/pen hierarchy routes), no change
   needed. Regression coverage: existing hierarchy/RLS tests plus the new farm-context journey.
7. **Tasks verification** — verified already correct (`t.farm_id` filter existed from the previous
   session); confirmed still holding via `tests/e2e/farm-context.spec.ts`.
8. **Map verification** — verified already correct (`GeographyService.list(farmId)`); no change.
9. **All Farms mode** — every farm-scoped query page treats a missing/invalid `?farm=` as an
   explicit "All farms" aggregate, visually distinguished via `Heading`'s new `scope` prop
   (§5 of the architecture doc).
10. **Farm switcher changes** — `src/app/shell/farm-switcher.tsx` rewritten to read scope from
    path-or-query and build farm-swap links that preserve the current page/section (§6).
11. **URL persistence** — `?farm=` carries across pagination/filter forms on each page (hidden
    field or preserved query string) and across the farm subnav on `/farms/[id]`
    (`src/app/[[...path]]/page.tsx`).
12. **Deep-link behavior** — stateless/server-validated every request; §8 of the architecture doc.
13. **Authorization/security** — no new authorization logic; `resolveFarmScope` reuses
    `LivestockService.farm()`, which already re-checks organization membership per call. RLS on
    the underlying tables (`economic_records`, `production_cycles`, `sensor_devices`,
    `automated_animal_observations`) is unchanged and is what actually prevents cross-tenant
    leakage even if a filter were bypassed.
14. **Cross-org attack tests** — `tests/farm-context.test.ts`: "an invalid or cross-organization
    farm id is safely ignored, not trusted" covers a malformed id, a real farm id belonging to a
    different organization, and a forged direct service call with a foreign `farmId`.
    `tests/e2e/farm-context.spec.ts` covers the same at the UI layer (`?farm=00000000-...`).
15. **Empty states** — farm-named empty copy added to Money/Production/Monitoring/Observations
    (e.g. "No expenses recorded for Epe Poultry Farm yet.").
16. **Org-wide livestock rollup** — investigated; `FarmProfileService.portfolio()` already powers
    a real owner/manager aggregate on Home. Documented as sufficient for now; a dedicated
    `/livestock` flat rollup route remains deferred (§9 of the architecture doc), not built this
    session — kept in scope-discipline with "don't invent aggregate queries just to populate every
    screen."
17. **Tests** — see "Verified working" above; full list of new assertions in
    `tests/farm-context.test.ts` (economics/cycles/sensors/observations isolation, All-farms
    aggregation, invalid/cross-org id handling).
18. **Playwright journey** — `tests/e2e/farm-context.spec.ts`: signs up "GreenField Livestock Ltd",
    creates "Epe Poultry Farm" and "Abeokuta Goat Farm", records a distinct expense/cycle/sensor/
    task per farm, verifies each farm-scoped view excludes the other farm's records, verifies "All
    farms" shows both, verifies the farm switcher swaps context in place on the Money page without
    returning to Home, verifies a deep link and an invalid `?farm=` id.
19. **Do-not-touch list** — respected: no sensor API, Survey123, Resend, OTP, invitations,
    billing, marketplace photos, external markets, AI, and no visual redesign beyond the minimal
    farm-name labeling this brief explicitly asked for.
20. **Documentation** — `docs/FARM_CONTEXT_ARCHITECTURE.md` (new), this file (new).

## Services changed

`src/server/context.ts` (new `resolveFarmScope` export), `src/server/economics.ts`,
`src/server/cycles.ts`, `src/server/sensors.ts`, `src/server/animal-intelligence.ts`.

## SQL / migrations added

None. Every new filter is an additional `WHERE` clause against existing columns
(`economic_records.farm_id`, `production_cycles.farm_id`, `sensor_devices.farm_id`, and
`zones.farm_id` joined through `pens.zone_id` for observations) — no schema change.

## UI files changed

`src/app/view-components.tsx` (`Heading` gains optional `scope`), `src/app/globals.css`
(`.heading-scope` rule), `src/app/economics/page.tsx`, `src/app/cycles/page.tsx`,
`src/app/environment/page.tsx`, `src/app/monitoring/observations/page.tsx`,
`src/app/[[...path]]/page.tsx` (farm subnav links), `src/app/product-actions.ts`
(`recordEconomicsAction`/`reverseEconomicsAction` redirect targets),
`src/app/shell/farm-switcher.tsx` (rewritten).

## Tests changed

**New**: `tests/farm-context.test.ts` (5 tests), `tests/e2e/farm-context.spec.ts` (1 journey, new
`farm-context` project added to `playwright.config.ts`). No existing test was weakened or deleted.

## Known gaps / honest remaining list

1. **`/livestock` org-wide rollup route** — still not built; Home's portfolio panel is judged
   sufficient for now (see §9 of the architecture doc). Next step if revisited: a
   `LivestockService.rollup()` query plus a route, added *before* a nav item, per the previous
   session's own advice (still correct).
2. **No farm-scope prefill on `/tasks/new` from the farm subnav** — creating a task from
   `/farms/[id]`'s subnav goes to a *farm-scoped list* (`/tasks?farm=<id>`), but the "+ New task"
   link on that list still opens a blank `/tasks/new` with no farm preselected (pre-existing
   behavior, not introduced this session). Small, easy fix: pass `?farm=` through to
   `/tasks/new` and prefill `TaskForm`'s farm select — left alone this session to keep the diff
   focused on the brief's actual "gap" (services silently not filtering), not incidental UX.
3. **`createCycleAction`/sensor `place`/`channel`/`reading` actions don't append `?farm=`** on
   redirect where they land on a farm-scoped list rather than a detail page — audited, and in
   every case the actual redirect target is a *detail* page (`/cycles/[id]`, `/environment/[id]`,
   a pen location page), not a list, so there was nothing to preserve. Only
   `recordEconomicsAction`/`reverseEconomicsAction` land on a list and needed the fix.
4. **`FARM_QUERY_ROUTES` in `farm-switcher.tsx` is a fixed list**, not derived from routing config.
   If a new farm-scoped query route is added later, it must be added to that list too or the
   switcher will fall back to the "no farm concept" behavior (land on `/farms/[id]` instead of
   preserving the page). Documented in the architecture doc §6; low risk since farm-scoped routes
   change rarely.
5. **No loading states / dark mode / account menu polish** — unchanged from the previous
   session's honest list; out of this session's scope entirely.

## Exact next task

If continuing this line of work, the next highest-value increment is item 2 above (prefill farm
context into `/tasks/new`, `/economics`'s "Record expense" and `/cycles`'s "Plan cycle" forms when
arriving from a farm-scoped list with a *different* farm than what's already selected — currently
only the currently-filtered farm's own forms prefill correctly, which covers the primary flow but
not every entry point). After that, the deferred `/livestock` rollup route (item 1) is the
next real gap.

## Handoff path

`docs/FARM_CONTEXT_ARCHITECTURE.md` (architecture, read first) → this file (status) →
`docs/SONNET_FULL_UI_UX_REDESIGN_HANDOFF.md` (previous session, now largely resolved by this one)
→ `docs/SONNET_PRODUCT_VISION_EXPANSION_HANDOFF.md` (broader multi-species/marketplace context).
