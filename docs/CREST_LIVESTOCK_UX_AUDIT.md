# Crest Livestock — Full UX Audit

Scope: every route under `src/app` as of commit `883a0a0`, before this redesign session's code
changes. Written by reading each route's server component, its data dependencies, and the shared
CSS (`src/app/globals.css`). No screenshots were captured for this audit pass (see
`SONNET_FULL_UI_UX_REDESIGN_HANDOFF.md` §Playwright for why); findings are from source + rendered
markup inspection, which is sufficient to identify the structural issues below — the issues are
almost all about information architecture and markup, not pixel-level rendering.

Severity legend: **CRITICAL** blocks a farmer from doing their job or actively misleads them,
**HIGH** causes frequent confusion/rework, **MEDIUM** is a real but survivable friction, **LOW**
is polish.

## Global (applies to every screen)

| Issue | Severity |
|---|---|
| No persistent farm/org context indicator. Every screen after `/farms/[id]` is one click from ambiguity about which farm you're looking at; deep pages (pens, animals, tasks) show a breadcrumb but no always-visible "you are in Farm X" chrome. | **CRITICAL** |
| Navigation is a single flat row (`Home / Tasks / Money / Market / Production / Monitoring` + a "More" drawer for Organizations/Team) reused verbatim for mobile via `.slice(0,4)`. Nothing about the desktop nav or the mobile nav was designed for its own device; the mobile bar is a mechanical truncation of the desktop list. | **CRITICAL** |
| No sidebar; no way to see nav + content at once on desktop >1024px — wasted horizontal space, and every navigation is a full top-of-page reach. | **HIGH** |
| "Farms" (org-wide list) and "Production" (`/cycles`) are both top nav destinations but conceptually both belong under "Farm" / "Livestock" — the flat list mixes backend module names (Production=cycles, Monitoring=environment sensors) with farmer language (Tasks, Money, Market). | **HIGH** |
| Terminology inconsistency: sidebar/nav says "Production" but the route and domain code call it "cycles"; nav says "Monitoring" for what the domain calls "environment"/sensors; "Farms" root page is unlabeled in nav (reachable only via brand logo click). | **MEDIUM** |
| Icons: none used anywhere except a stray emoji pin in the map picker and emoji placeholders in market cards/gallery (📷-style). No consistent icon set. | **MEDIUM** |
| All interactive feedback is text-only (`.success`/`.error` bands); no toast, no inline field-level validation styling beyond native browser validation. | **MEDIUM** |
| Loading states: none. Every page is a server component with no `loading.tsx`/Suspense boundary — full blank-to-content flash, no skeleton. | **HIGH** |
| Type scale is 2 sizes (`h1` clamp 28–40px, `h2` 18px) plus ad hoc `font-size` on `.hint`/`.muted`/`.metric-value` — no defined scale, no card-title level distinct from h3. | **MEDIUM** |

## Screen-by-screen

### `/login`, `/signup`, `/forgot-password`, `/reset-password/[token]`
- **Who**: any user, signed out. **Problem solved**: get into the product. **Primary action**: submit credentials.
- **Issues**: Forms are unstyled `.record-form` stacks with no visual hierarchy separating "sign in" from "forgot password"/"create account" links; no brand presence beyond the header logo; error state is a generic red band with no specific recovery guidance. **MEDIUM** (functional, not confusing, just visually thin).

### `/setup` (onboarding)
- **Who**: owner/manager, first farm. **Problem solved**: get a usable farm + livestock without teaching the schema. **Primary action**: complete the guided steps.
- Already a real step flow (`onboarding-progress`, `onboarding-step`) added in `da7bb58` — species checklist, Nigeria location picker, animated step transitions. This is the best-built screen in the app.
- **Issues**: no explicit "optional" affordance for sensor/automation setup distinct from the required steps — it's implicit in copy only, not visually separated. **MEDIUM**. Progress list has no way to jump back to a completed step by clicking (sequential only, unverified without live testing). **LOW**.

### `/organizations`, `/organizations/members`
- **Who**: any signed-in user without an active org (first), or owner/manager (members). **Problem solved**: pick/create an org; manage team access.
- **Issues**: `/organizations` is the *only* place org identity is chosen, and it's a page you only see once — after that there is no way to switch organizations without knowing to navigate back here (it's not in nav at all for users who already have one org, and buried in "More" otherwise). **CRITICAL** for any multi-org user (accounts consulting for multiple farms). Membership cards use `<form>` styled as `.card`, which is a screen-reader/keyboard trap risk (button inside a link-styled block, no visible affordance that the whole card is submit-shaped). **MEDIUM**.

### Home (`/`, `src/app/[[...path]]/page.tsx` root branch)
- **Who**: everyone post-login. **Problem solved**: "what's the state of my operation, what do I do next." **Primary action**: varies by role — new users see "Set up a farm"; established users scan Needs Attention → act.
- Already has a real Needs Attention block, a livestock snapshot, a Today/tasks block, and an org portfolio grid — better than most of the rest of the app. This is legitimate prior work, not a KPI-tile dashboard.
- **Issues**: Sections are unconditionally stacked with no visual priority — Needs Attention, Livestock snapshot, Today, and Portfolio all render as identical `.panel` boxes; nothing tells the eye where to look first except an orange background if attention items exist. **HIGH**. No quick actions (record count, add task, record income/expense) — every action requires navigating to the target page first. **HIGH**. "Set up a farm" and "Business tools" are plain paragraph links competing with nothing else for visual weight, easy to miss. **MEDIUM**. No role-based variation — a field worker with only `task.read` gets the same portfolio-heavy layout structure (minus a few gated sections) instead of a task-first view. **HIGH**.

### Farm page (`/farms/[id]`)
- **Who**: manager/supervisor working a specific farm. **Problem solved**: operate that farm. **Primary action**: open a zone, or (if permitted) create one.
- **Issues**: This is purely a hierarchy browser (Farm → Zones → Pens) with no farm-scoped Tasks/Production/Money/Monitoring — to do anything else for this farm you leave the farm page entirely and re-filter global Tasks/Economics/Monitoring pages by farm. The farm is not an "operating center," it's a folder browser. **CRITICAL**. Farm location/profile is buried behind a collapsed `<details>`. **LOW**.

### Zone (`/zones/[id]`), Pen (`/pens/[id]`), Pen sub-routes (`/pens/[id]/animals`, `/pens/[id]/observations`, `/pens/[id]/location`)
- **Who**: field-level staff recording counts/observations. **Problem solved**: record and view population/physical-count evidence for one area.
- **Issues**: Species-aware terminology (Pen→"Coop"/"Paddock" etc.) is a genuine strength already in place. Deep nesting (Farm→Zone→Pen→sub-route) with only a breadcrumb for orientation, no persistent farm context chrome — easy to lose track of which farm you're in 3 levels down. **HIGH** (same root cause as the global farm-context issue).

### `/animals/[id]`
- **Who**: staff tracking an individual animal. **Problem solved**: see one animal's history.
- Not deeply reviewed line-by-line in this pass; inherits the global chrome issues. **MEDIUM** (unverified beyond that).

### `/cycles`, `/cycles/[id]` (Production)
- **Who**: manager tracking a production cycle. **Problem solved**: see cycle progress/output.
- **Issues**: Nav label "Production" vs. route/domain term "cycles" — a farmer clicking "Production" has no way to predict this is where cycles live. **MEDIUM**.

### `/economics` (Money)
- **Who**: owner/manager. **Problem solved**: what did I spend/earn, what's it costing.
- Real ledger with expense/revenue entry, reversal-based corrections, category totals — functionally solid.
- **Issues**: Presented as an accounting ledger (raw `kind · category · amount` rows, "Latest 50 entries", category totals as a flat paragraph list) rather than "what's costing most / what happened recently" — exactly the anti-pattern the brief calls out. **HIGH**. The record form is a single dense `ProductForm` with all fields (kind, category, cycle, amount, currency, quantity, unit, description, timestamp) visible at once, no progressive disclosure, no default currency prominence. **MEDIUM**. "Cost per animal: Insufficient data" is shown permanently as inline prose instead of a normal empty state. **LOW**.

### `/tasks`, `/tasks/new`, `/tasks/[id]`
- **Who**: supervisor (assign), field worker (complete). **Problem solved**: know what to do today, mark it done.
- Filters (view/status/assignee/farm/priority) exist and task cards show status/priority/overdue badges — a solid foundation.
- **Issues**: Default view is `active`, not `today` — there's no dedicated "Today" lens distinct from "not completed," despite the brief's Today/Overdue/Upcoming/Completed model. **HIGH**. Filter bar has 4 selects + submit with no saved/default view for a field worker who only ever wants "my tasks today." **MEDIUM**. Completion is presumably a form on the detail page (`transition-form.tsx`) reached only after opening the task — no fast-complete affordance from the list. **HIGH** for field-worker efficiency.

### `/environment`, `/environment/[id]` (Monitoring)
- **Who**: manager with sensor hardware. **Problem solved**: see sensor health/readings.
- Explicitly optional per product constraints (no sensor API work this session) — reviewed only for nav placement. Nav label "Monitoring" is fine; gating on `sensor.manage` capability is appropriate. **LOW**.

### `/monitoring/observations`
- Field observation log; not deeply reviewed. Likely duplicates some of what shows in Home's "Today" panel. **LOW** (unverified).

### `/marketplace`, `/marketplace/[id]`, `/marketplace/mine`, `/marketplace/new`
- **Who**: sellers (owner/manager with `economics.write`) and buyers (any org member browsing). **Problem solved**: list farm products, discover/buy from others.
- Already a real catalogue (883a0a0): search, category pills, cards with price/seller/availability badges, a detail page with a facts grid and inquiry CTA, location privacy preserved (no exact address). This is good, comparatively modern UI already.
- **Issues**: Category pill bar can overflow on narrow screens (`overflow-x:auto`) with no visible scroll affordance (no fade/arrow), easy to not notice more categories exist. **LOW**. "My listings & orders" is a plain text link with equal visual weight to "Sell from production" — two CTAs of the same style competing. **MEDIUM**. No empty state guidance differentiating "no listings anywhere" vs. "no results for your filters" (both use the same `<Empty>` copy path currently). **LOW**.

### `/integrations`
- **Who**: owner/manager connecting Survey123/external tools. Out of scope for implementation this session per explicit constraints; nav-gated correctly behind `hierarchy.write`. **LOW**.

## Summary counts

- CRITICAL: 4 (global farm-context ambiguity, flat/undifferentiated nav, org switch is a one-time hidden page, farm page is not an operating center)
- HIGH: 9
- MEDIUM: 10
- LOW: 8

These four CRITICAL items are exactly what §2/§3 of the redesign brief targets (IA/nav rebuild,
farm switcher, farm-page-as-operating-center, home hierarchy) and are what this session's
implementation time went into. See `CREST_LIVESTOCK_UX_REDESIGN.md` for what changed and
`SONNET_FULL_UI_UX_REDESIGN_HANDOFF.md` for exact remaining work.
