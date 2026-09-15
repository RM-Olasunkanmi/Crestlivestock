# Farm Context Architecture

Written at the end of the farm-context session (2026-09-15), which closed the gap identified by
`docs/SONNET_FULL_UI_UX_REDESIGN_HANDOFF.md`: several screens visually appeared to sit inside a
selected farm while their underlying services were still organization-wide. This document is
normative for how farm scope works today; where it conflicts with code, the code is authoritative
(re-verify before relying on it, the same rule `docs/PRODUCT_CONSTITUTION.md` uses elsewhere).

## 1. Two kinds of page, by design

**Organization-wide** — no farm concept at all: organization settings, team/membership
management, organization-wide Market (buying/selling can cross farms and even organizations),
Home's own hero/task summary section (it aggregates across the whole portfolio deliberately).

**Farm-scoped, with an explicit "All farms" mode** — Tasks, Money (Economics), Production
(Cycles), Monitoring (Environment/sensors and Animal observations), Map, and the farm hierarchy
itself (Farm → Zone → Pen). Each of these can show one farm's data or, when no farm is selected,
an explicit organization-wide aggregate. The aggregate is never presented as if it were a single
farm's data — see §5.

Livestock (pens/zones/counts) was already inherently farm-scoped through the hierarchy
(`/farms/[id]`, `/zones/[id]`, `/pens/[id]`) and needed no change. Map
(`/farms/[id]/map`, via `GeographyService.list(farmId)`) was already genuinely farm-scoped and
needed no change either — both were verified against this session's fixtures, not just assumed.

## 2. How farm scope reaches a page

There is no server-side "current farm" session concept — farm scope always comes from the URL,
in one of two shapes:

- **Path-scoped**: `/farms/[id]`, `/farms/[id]/map`, `/zones/[id]`, `/pens/[id]`. The id is a URL
  segment, and the page 404s (`notFound()`) if it doesn't resolve to a farm/zone/pen in the
  caller's own organization.
- **Query-scoped**: `/tasks?farm=<id>`, `/economics?farm=<id>`, `/cycles?farm=<id>`,
  `/environment?farm=<id>`, `/monitoring/observations?farm=<id>`. The param is optional; its
  absence means "All farms" for that page, not an error.

## 3. Server-side validation: `resolveFarmScope`

`src/server/context.ts` exports `resolveFarmScope(service: LivestockService, rawFarmId)`. Every
query-scoped page calls it once, right after `resolveContext()`:

```ts
const { membership: m, service: livestock } = await resolveContext();
const farm = await resolveFarmScope(livestock, (await searchParams).farm);
```

It re-resolves the raw string through `LivestockService.farm(id)`, which re-checks organization
membership and only returns rows belonging to the caller's own organization (RLS plus an explicit
`WHERE`). A malformed id, an id from a different organization, or an id that no longer exists all
resolve the same way: silently to `null`, which every farm-scoped page treats as "All farms."
There is no separate "invalid farm" error state — from the caller's side an attack attempt, a
stale bookmark, and a deleted farm are indistinguishable, and all three degrade safely to the
organization-wide view rather than leaking another organization's data or breaking the page.

This is defense in depth, not the only layer: even a service call made with a raw, unvalidated
`farmId` (bypassing `resolveFarmScope` entirely) can only ever match rows that also satisfy
`organization_id = crest.organization_id` under RLS, so a foreign id yields zero rows, never
another tenant's data. `tests/farm-context.test.ts` exercises both layers directly.

## 4. Service-layer filtering

Four services gained an optional `farmId` filter parameter (all default to `null`, meaning
unfiltered/"All farms" — existing callers that don't pass it are unaffected):

- `EconomicsService.overview(cycleId, farmId)` — `src/server/economics.ts`
- `CycleService.list(farmId)` — `src/server/cycles.ts`
- `SensorService.overview(penId, farmId)` — `src/server/sensors.ts` (devices carry `farm_id`
  directly)
- `AnimalIntelligenceService.list(penId, farmId)` — `src/server/animal-intelligence.ts` (joins
  through `pen → zone → farm` since observations only carry `pen_id`)

Each filter is a plain `($N::uuid IS NULL OR farm_id=$N)` clause layered onto the existing
tenant-scoped query — it narrows an already-tenant-scoped result set, it never widens one. A
`farmId` that doesn't belong to the caller's organization is not a distinct code path; it is just
a `farm_id` that matches nothing once RLS has already restricted the rows to that organization.

Tasks (`TaskService.list`) already had this via `t.farm` in `taskFilterSchema` from the previous
session; it needed no change.

## 5. Presentation: never letting the visual and data context disagree

`Heading` (`src/app/view-components.tsx`) takes an optional `scope: { id, name } | null`. Passing
it renders a small line under the eyebrow: the farm's name when scoped, or the literal text
**"All farms"** when explicitly viewing the aggregate. Omitting `scope` entirely (its default)
means "this page has no farm concept," which is different from passing `null` ("this page has a
farm concept and the aggregate is currently selected") — Home and Market omit it; Money,
Production, Monitoring pass it.

Every farm-scoped query page also shows a one-line "Showing only `<farm>`'s ..." banner with a
"View all farms →" link back to the unfiltered URL, and empty states name the farm explicitly
("No expenses recorded for Epe Poultry Farm yet.") instead of a generic "No records."

## 6. The farm switcher preserves context across navigation

`src/app/shell/farm-switcher.tsx` used to compute the current farm purely from a `/farms/[id]`
path match, and every switch link went to `/farms/[id]` regardless of where the user currently
was — meaning switching farms from Money or Production silently bounced the user back to the farm
overview page. It now:

- Reads the active farm from either the path (`/farms/[id]/...`) or, on one of a fixed
  `FARM_QUERY_ROUTES` list (`/tasks`, `/economics`, `/cycles`, `/environment`,
  `/monitoring/observations`), the `?farm=` query param.
- Builds each menu link's destination (`hrefForFarm`) to match where the user already is: a
  path-scoped page keeps its sub-path with the id swapped (`/farms/A/map` → `/farms/B/map`); a
  query-scoped page keeps every other query param and only sets/clears `farm`
  (`/economics?cycle=X&farm=A` → `/economics?cycle=X&farm=B`); anywhere else (Home, Market, an
  admin page) a farm pick lands on that farm's operating center (`/farms/[id]`), and "All farms"
  lands on Home.

This means selecting a different farm from the switcher, while on Money/Production/Monitoring/
Tasks/the farm overview/Map, keeps the user on the same section and simply swaps the data —
exactly the "Epe → Abeokuta, without returning to the dashboard" requirement.

## 7. Actions preserve farm context after a write

`recordEconomicsAction` and `reverseEconomicsAction` (`src/app/product-actions.ts`) redirect back
to `/economics?farm=<farmId>` (the farm the record belongs to) instead of the bare `/economics`,
so recording or reversing a farm-scoped entry doesn't silently drop the user into the org-wide
aggregate. `createCycleAction` still redirects to the cycle's own detail page
(`/cycles/[id]`), which is not itself farm-scoped and carries the cycle's `farm_id` regardless of
which list view the user came from. The farm subnav on `/farms/[id]` (`src/app/[[...path]]/
page.tsx`) links to `/tasks?farm=`, `/cycles?farm=`, `/economics?farm=`, `/environment?farm=`
directly, replacing the previous org-wide links.

## 8. Deep links

Because scope resolution happens entirely server-side on every request (there is no client-only
"remembered farm"), a bookmarked or shared URL like `/economics?farm=<id>` always re-authenticates,
re-checks organization membership, and re-validates the farm id fresh — the same code path as
clicking through the UI. There is nothing that depends on how the user arrived at the URL.

## 9. Org-wide livestock rollup (deferred, documented as such)

The previous handoff flagged a missing "all pens across all farms" list/query. A portfolio-level
aggregate already exists and is used on Home: `FarmProfileService.portfolio()`
(`src/server/farm-profile.ts`) returns, per farm, expected animals, active cycles, species
present, and task/observation exception counts, rolled into Home's "Livestock snapshot" and
"Organization portfolio" panels. That covers the owner/manager portfolio-summary need described in
this session's brief without a new service or nav item. A dedicated `/livestock` route with a flat
cross-farm pen list remains genuinely unbuilt and is still the right next increment if it's ever
needed — deferred deliberately, not silently dropped.

## 10. What did not change

No RLS policy, no migration, no authorization/capability logic, no route was removed or renamed,
and no visual redesign beyond the minimal "which farm is this" labeling described in §5. The
farm-scoped/organization-wide split from §1 is unchanged from before this session; only the
services and links that claimed farm scope without actually filtering by it were fixed.
