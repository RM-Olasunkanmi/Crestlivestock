# Crest Livestock — Design System

Design framework for this session: `ui-ux-pro-max` (loaded via the Skill tool). Concrete decisions
below cite which guideline drove them. This document describes what actually shipped in
`src/app/globals.css`, `src/app/shell/*`, and the touched pages — not an aspirational spec.

## Brand direction

Deep navy + teal + warm cream + a **muted agricultural green used sparingly** for positive/health
signals. Deliberately **not** the skill's default "Organic Biophilic" agriculture palette (all
greens, `--color-primary:#15803D`) — the brief explicitly rules that out as a cliché for this
category, and an all-green UI reads as decoration rather than status. Instead: navy/teal (already
present in the pre-existing tokens from the `da7bb58`/`883a0a0` sessions) stayed as the dominant
brand colors, and green (`--sage`) was added as a *third*, restrained color reserved for species
badges and "on track" signals — this follows ui-ux-pro-max's `color-semantic` guidance (name
tokens by role: primary/accent/success, not "the green one") and `color-not-only` (a status is
never conveyed by color alone — the Needs Attention item still has an icon and text, not just a
colored border).

## Tokens (`src/app/globals.css :root`)

```
--navy:#0f2a3d        brand / page titles / active nav
--teal:#0f7a72        primary accent / links / focus targets
--teal-strong:#0a5a54 active state text on light backgrounds
--sage:#4f7a4a / --sage-soft:#e7f0e3   agricultural green, used only for species badges + "clear" attention state
--cream / --ground:#faf6ec   page background
--paper:#fff           card/panel surfaces
--ink:#1c2b28 / --muted:#5b6a66   text
--danger / --danger-soft, --warn / --warn-soft, --success-soft / --success-ink   status colors (paired with icon/text, never color alone)
```

Spacing (`ui-ux-pro-max` §5 `spacing-scale`, 8px rhythm): `--space-1..8` = 4/8/12/16/24/32/48/64px.
Applied to the app shell, quick actions, attention list, and new sections; the pre-existing
stylesheet's ad hoc pixel values were left alone where changing them risked visual regressions
outside this session's scope (see "Known UX issues remaining" in the handoff doc).

Type scale (`ui-ux-pro-max` §6 `font-scale`, tuned up from a typical SaaS scale for outdoor/mobile
reading per the brief):
```
--text-page-title     clamp(26px,4vw,36px)   h1
--text-section-title  19px                   h2
--text-card-title     16px                   h3
--text-body           15px                   p
--text-secondary      13px                   .muted, meta lines
--text-caption        11px                   .eyebrow, monospace labels
```

Radii: `--radius-sm:6px / --radius-md:10px / --radius-lg:14px`. Motion: `--motion-fast:120ms`,
`--motion-base:180ms`, `--motion-slow:250ms` — all within the skill's 120–250ms guidance for
drawers/menus/sheets, and every animation is wrapped or covered by a
`@media(prefers-reduced-motion:reduce)` rule (pre-existing global rule retained, plus the shell's
own reduced-motion override for the farm switcher/more-sheet).

**No dark mode.** The legacy stylesheet has many hardcoded light-surface colors (status/priority
badges, notice banners) that a partial dark palette would make inconsistent rather than better.
Out of scope for this session; see handoff doc.

## Navigation pattern

`ui-ux-pro-max` §9 `adaptive-navigation`: "Large screens (≥1024px) prefer sidebar; small screens
use bottom/top nav." Implemented exactly at that breakpoint:
- **≥1024px**: `.app-sidebar` (fixed left, 252px) carries all navigation — primary items plus a
  "More" group, visible (not hidden behind a drawer, unlike the previous single-row nav).
- **<1024px**: `.app-bottom-nav`, a real mobile tab bar (§9 `bottom-nav-limit`: max 5 items) —
  Home/Tasks/Market/(Money)/More, where More opens a bottom sheet (§9 `drawer-usage`,
  `modal-escape`) with every remaining destination plus sign-out.
- The **top context bar** (`.app-topbar`) never duplicates nav links (§9 `navigation-consistency`,
  `avoid-mixed-patterns`) — it only carries the farm switcher, a Needs-Attention bell, and the
  role badge, which is what the brief asked it to hold.

## Components introduced

`src/app/shell/`: `app-shell.tsx` (sidebar + topbar + mobile nav + more-sheet composition),
`farm-switcher.tsx`, `nav-config.ts` (shared types), `icons.tsx` (hand-authored 24×24 stroke icon
set — see "Icons" below).

Reused/extended existing primitives rather than introducing new ones where the old one already
fit: `.card`, `.panel`, `.metric`, `Heading`, `Empty`, `LocationCard` (all from
`src/app/view-components.tsx`) were kept. New CSS component classes: `.attention-panel` /
`.attention-items` / `.attention-item` (Needs Attention), `.quick-actions` / `.quick-action`,
`.farm-subnav` (farm operating-center tabs), `.task-view-tabs` (Today/Overdue/Upcoming/Completed),
`.form-advanced` (progressive disclosure wrapper for `ProductForm`), `.button-secondary` /
`.button-ghost` / `.button-success` (button hierarchy, see below).

## Buttons

Hierarchy is now explicit rather than every link/button sharing one visual weight (audit MEDIUM
finding, Market page's two equal-weight CTAs):
- **Primary** — `.button-link` / `<button>` (filled teal, existing).
- **Secondary** — `.button-secondary` (teal outline, no fill) — used for "My listings & orders"
  next to the primary "Sell from production" CTA, and for "Clear filters" in the market empty
  state.
- **Ghost** — `.button-ghost` (neutral outline) — available for low-emphasis actions; not yet
  applied everywhere it could be (see handoff doc).
- **Danger** — `.button-danger` (pre-existing, red) — task rejection/cancellation.
- **Success** — `.button-success` (dark green) — the new one-click "Mark complete" quick action on
  task cards.

## Icons

One hand-authored, dependency-free SVG icon set (`src/app/shell/icons.tsx`), 24×24 viewbox,
1.75px stroke, `strokeLinecap/Linejoin:round` — consistent stroke weight across the set per
`ui-ux-pro-max` "Stroke Consistency" and "no-emoji-icons". Chosen over pulling in
`@phosphor-icons/react` or `lucide-react` (the skill's recommended default) to avoid adding a
dependency for ~15 icons used only in the shell; every icon used elsewhere in the app before this
session (market category emoji, map picker pin emoji) was **not** touched — those remain a known
inconsistency, called out in the handoff doc rather than silently left unmentioned.

## Empty / loading / error / success states

- **Empty**: `.empty` restyled (dashed border → rounded card, centered, `.empty-title` +
  actionable copy + CTA) and applied with real differentiated copy on Home ("no farms yet" vs.
  permission-gated), Market (filtered-empty vs. nothing-listed-yet, each with its own CTA), Tasks
  (per-view copy: "Nothing due today", "Nothing overdue — good place to be", etc.), and Money
  ("no categories yet" / "no entries yet").
- **Loading**: not implemented this session — every route is still a server component with no
  `loading.tsx`/skeleton. Documented as a known gap, not silently dropped (see handoff doc).
- **Error**: unchanged (`.error` band) — a full error-message rewrite across every action was out
  of scope for the time available; flagged as next work.
- **Success**: unchanged (`.success` band, `SaveNotice`) — functional, not restyled this session.

## What this session deliberately did not restyle

Task-card badges, market listing cards, the animal/cycle/environment detail pages, and the
login/signup forms kept their existing visual treatment (colors/spacing now inherit the new
tokens automatically since they reference the same CSS variables, but their layout/markup was not
rebuilt). This was a scope call to get the CRITICAL navigation/IA fix and Home/Tasks/Money/Market
polish done solidly rather than touching everything shallowly — see the audit's severity ranking
for why those were deprioritized.
