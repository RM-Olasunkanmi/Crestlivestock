# Crest Livestock — UX Redesign (this session)

Builds on `da7bb58` (nav/dashboard/onboarding pass) and `883a0a0` (Market catalogue redesign).
Neither was redone — the Market catalogue's cards/search/categories/detail pages from `883a0a0`
are untouched except for button-hierarchy and empty-state polish (see below).

## Navigation — before / after

**Before**: one `.desktop-nav` row (`Home / Tasks / Money / Market / Production / Monitoring`) plus
a "More" drawer (Organizations, Team), reused for mobile via `primary.slice(0,4)` — no farm/org
context indicator anywhere in the chrome.

**After**: `src/app/shell/app-shell.tsx` — a real desktop sidebar (`≥1024px`) with all nav visible
(primary + "More" secondary group, no drawer), a top context bar (farm switcher, Needs-Attention
bell, role, sign out) that never repeats nav links, and a purpose-built mobile bottom nav
(`<1024px`, 4 items + "More" bottom sheet). Sign-out is a single always-reachable topbar icon
button rather than living only inside a hidden panel, on any breakpoint.

## IA — before / after

**Before**: Home, Tasks, Money, Market, Production, Monitoring, Organizations, Team — flat, mixing
farmer language with backend module names ("Production" = cycles, "Monitoring" = sensors).

**After**: same underlying routes (no new pages fabricated — see "What wasn't built" below), but
grouped: **primary** = Home, Tasks, Market, Money, Production; **secondary ("More")** = Monitoring,
Team, Organizations, Integrations. This is a lighter version of the brief's Home/Farm/Livestock/
Work/Money/Market hypothesis — "Farm" and "Livestock" were not split out as separate top-level nav
destinations because there is no dedicated aggregate route for either today (see below); Home
already serves as the farm list + org portfolio entry point, and farm-level work now happens on
the farm page itself via a new subnav rather than needing a separate "Farm" nav item.

## Farm switcher

`src/app/shell/farm-switcher.tsx` — a client component in the top bar (all breakpoints) showing
organization name + current farm (read from the URL, `/farms/[id]`, since the app has no
server-side "current farm" session concept) or "All farms". Dropdown lists every farm plus a
"Switch organization →" link to `/organizations` — the only place org switching lived before, and
it wasn't reachable from anywhere else.

## Farm page → operating center

`src/app/[[...path]]/page.tsx`, `farms` branch: added `.farm-subnav` (Overview / Tasks / Map /
Production / Money / Monitoring). Tasks and Map are genuinely farm-scoped (Tasks via the existing
`farm` query filter; Map already was). Production, Money and Monitoring have **no per-farm filter
in the domain layer** — the subnav links to the org-wide pages rather than fabricating a scope
that doesn't exist server-side. This is a partial fix of the audit's CRITICAL "farm page is a pure
hierarchy browser" finding; full per-farm scoping of Production/Money/Monitoring is the top item
in the handoff doc's next-task list.

## Home

`src/app/[[...path]]/page.tsx`, root branch. Same data (no new queries beyond what was already
fetched), restructured: Needs Attention now leads (`#attention` anchor, linked from the topbar
bell), each item shows what/where/priority with a distinct `.attention-item` treatment instead of
a plain link list; a new role-aware Quick Actions row (Create task / Add farm / Record
expense-income / Sell / My tasks today, each gated by the same capability checks already used
elsewhere) sits directly below; Today, Livestock snapshot, Organization portfolio, and Farms follow
in that order. Farms empty state now differentiates "no farms, can create" vs. "no farms, ask an
owner."

## Tasks

`src/app/tasks/`: replaced the `<select name="view">` with a real Today/Overdue/Upcoming/
Completed/All tab strip (`task-filters.tsx`), default view changed from "active" to "today"
(`src/domain/tasks.ts`, `src/server/tasks.ts` — "today" = due today or undated, so unscheduled
work still surfaces). Status/priority/farm/assignee filters moved into a collapsed "More filters"
`<details>`. Added a one-click "Start" / "Mark complete" action directly on the task card
(`quickTransitionAction` in `src/app/task-actions.ts`) so a field worker doesn't have to open the
detail page to advance a task — only for the transitions that don't require a note (blocked/
cancelled still route to the full form, unchanged domain rule in `src/domain/tasks.ts`). Per-view
empty-state copy.

## Money

`src/app/economics/page.tsx`: reordered to lead with "What's costing / earning most" (category
totals, sorted descending) before the raw entry list (now "Recent activity"); the record form's
`cycleId`/`quantity`/`unit` fields moved behind a new `.form-advanced` `<details>` in
`src/app/product-form.tsx` (a generic `advanced?: boolean` flag on `ProductField`, opt-in so the
14 other pages using `ProductForm` are unaffected). Empty states now name the specific missing
thing and point at the form.

## Market

Not rebuilt — `883a0a0`'s catalogue (cards, categories, search, detail pages, location privacy)
stands. Changes this session: "My listings & orders" demoted from equal-weight `.link-button` to
`.button-secondary` next to the primary "Sell from production" CTA (button-hierarchy fix); empty
state now differentiates "no results for these filters" (with a Clear filters CTA) from "nothing
listed yet."

## Onboarding

`src/app/setup/setup-form.tsx`: step 5 ("Automation") now has an explicit "Optional — not required
to finish" badge and a dashed-border visual treatment separating it from the four required steps,
instead of relying on the word "(optional)" in a plain heading.

## What this session did NOT build (be honest about scope)

- No dedicated org-wide "Livestock" rollup page. Population data lives at farm→zone→pen
  granularity with no aggregate query backing a cross-farm livestock view; Home's "Livestock
  snapshot" panel is the closest existing thing. Fabricating a nav item pointing at a page with no
  real data behind it would have been worse than not adding it — see handoff doc's next task.
- No per-farm filtering for Production/Money/Monitoring (the farm subnav is honest about this,
  linking to org-wide pages).
- No loading skeletons (`loading.tsx`/Suspense) — every route is still server-rendered with no
  interim state.
- No dark mode (see design system doc for why).
- No rebuild of Animals, Cycles, Environment/Monitoring detail pages, or the login/signup forms —
  they inherit the new color/spacing/type tokens automatically (same CSS variables) but their
  markup/layout is untouched.
