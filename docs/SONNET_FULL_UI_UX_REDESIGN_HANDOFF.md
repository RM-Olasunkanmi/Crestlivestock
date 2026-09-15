# Full UI/UX Redesign — Handoff

Session scope: IA/navigation/shell rebuild + Home/Farm/Tasks/Money/Market/Onboarding polish,
building on `da7bb58` (nav/dashboard/onboarding) and `883a0a0` (Market catalogue). Nothing
committed — everything below is uncommitted on `main`, matching the two prior sessions' handoff
pattern. Read `CREST_LIVESTOCK_UX_AUDIT.md`, `CREST_LIVESTOCK_DESIGN_SYSTEM.md`, and
`CREST_LIVESTOCK_UX_REDESIGN.md` first; this doc is the "what to do next" summary.

## Verified working (this session, on this machine)

- `npm run typecheck` — clean
- `npm run lint` — clean
- `npm test` — 188 passed, 5 skipped, 21 files passed / 1 skipped
- `npm run build` — succeeds (Next 16.3.5 / Turbopack)
- `npm run test:e2e` — **15/15 passed** after fixing selectors/thresholds the redesign
  legitimately changed (see below)
- `npm audit` — 0 vulnerabilities

## e2e tests updated (and why each one was a legitimate UI-text/behavior change, not a fudge)

- `tests/e2e/*.spec.ts` (7 files): `"Your farms"` → `"Your operation"` (Home's `<h1>` text
  changed as part of the hierarchy rework).
- `tests/e2e/population.spec.ts`: the mobile/desktop nav breakpoint check moved from `<=680` to
  `<1024`, matching the new sidebar/bottom-nav breakpoint (`ui-ux-pro-max` `adaptive-navigation`:
  sidebar ≥1024px).
- `tests/e2e/expansion.spec.ts`: economics test now opens the new "More details (optional)"
  `<details>` before filling the cycle-allocation field, since that field is now progressively
  disclosed rather than always visible.
- `src/domain/tasks.ts` / `src/server/tasks.ts`: no test file needed editing here, but the "today"
  task view was defined to include undated tasks (not just tasks due today) specifically so the
  existing `tasks.spec.ts` assignment-flow test (which creates a task with no due date and expects
  to see it in the worker's default task list) kept working — this was a deliberate product
  decision, not a workaround: an assigned task with no due date is still "todo," and hiding it
  from the default view would be a real regression for field workers.
- No security/domain/RLS assertion was weakened. `auth.spec.ts`'s cross-tenant/suspension checks
  and `marketplace.spec.ts`'s location-privacy assertion are untouched except for the heading text.

## Known UX issues remaining (honest list, ranked)

1. **No org-wide Livestock rollup.** The brief's IA hypothesis included a top-level "Livestock"
   nav item; it wasn't added because no aggregate query exists to power it (population lives at
   farm→zone→pen granularity, expected/mortality per-farm is already summarized on Home, but there
   is no "all pens across all farms" list view or query in `src/server/livestock.ts`). Next step:
   add a `LivestockService.rollup()` query and a `/livestock` route before adding the nav item —
   don't add the nav item first.
2. **Production/Money/Monitoring aren't farm-scoped.** The new farm subnav (`src/app/[[...path]]/
   page.tsx`, `farms` branch) links to org-wide pages for these three because
   `src/server/economics.ts`, `src/server/cycles.ts`, `src/server/environment.ts` (verify exact
   filenames) have no `farm_id` filter today. Tasks already supports `?farm=`, which is why only
   Tasks and Map are genuinely farm-scoped in the new subnav. Add farm filters to those three
   services + their page `searchParams`, then update the subnav links from `/economics` to
   `/economics?farm=<id>` etc.
3. **No loading states.** Every route is still a server component with no `loading.tsx` /
   Suspense boundary — a slow query means a blank-to-content flash, not a skeleton. Given the
   route structure (mostly one file per dynamic segment), the fastest win is a shared skeleton
   component plus one `loading.tsx` per top-level route folder.
4. **No dark mode.** See design system doc.
5. **Error messages unchanged.** `.error` bands still show raw `describe(error)` output in most
   places rather than "what failed / is data safe / what to try" copy. Out of scope for the time
   available this session.
6. **Icon inconsistency outside the shell.** The new `src/app/shell/icons.tsx` set is only used in
   the app shell. Market listing cards/gallery still use an emoji placeholder (📷-ish) for
   photos, and the map picker still uses an emoji pin. Not touched this session — flagged, not
   silently left.
7. **Animals/Cycles/Environment detail pages, login/signup forms** — not rebuilt, see design
   system doc's "What this session deliberately did not restyle."
8. **Topbar profile control is minimal** — role badge + a single always-visible sign-out icon
   button, no dropdown with account details/settings. Good enough for now; a proper account menu
   is a reasonable next add.
9. **Farm switcher has no keyboard-only farm search** for orgs with many farms (just a scrollable
   list, `max-height:260px`). Fine for the demo/test scale; revisit if an org has 50+ farms.

## Exact next task (single most valuable next step)

Add `farm_id` filters to `EconomicsService`, `CycleService` (production), and the environment/
sensor service, thread a `?farm=` query param through `/economics`, `/cycles`, `/environment`
the way `/tasks` already does, then update the farm subnav links in `src/app/[[...path]]/page.tsx`
(`farms` branch) from the org-wide URLs to the farm-scoped ones. This finishes the "farm page as
operating center" fix that this session only partially completed (audit CRITICAL #4), and is the
natural continuation of the CRITICAL-priority work this session focused on.

## Files changed this session

**New**: `src/app/shell/app-shell.tsx`, `src/app/shell/farm-switcher.tsx`,
`src/app/shell/nav-config.ts`, `src/app/shell/icons.tsx`, `docs/CREST_LIVESTOCK_UX_AUDIT.md`,
`docs/CREST_LIVESTOCK_DESIGN_SYSTEM.md`, `docs/CREST_LIVESTOCK_UX_REDESIGN.md`,
`docs/SONNET_FULL_UI_UX_REDESIGN_HANDOFF.md` (this file).

**Deleted**: `src/app/nav.tsx` (superseded by `src/app/shell/`).

**Modified**: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/[[...path]]/page.tsx`,
`src/app/economics/page.tsx`, `src/app/marketplace/page.tsx`, `src/app/product-form.tsx`,
`src/app/setup/setup-form.tsx`, `src/app/task-actions.ts`, `src/app/tasks/page.tsx`,
`src/app/tasks/task-card.tsx`, `src/app/tasks/task-filters.tsx`, `src/domain/tasks.ts`,
`src/server/tasks.ts`, and the 7 e2e spec files listed above.

**Dependencies added**: none. The icon set is hand-authored SVG rather than a new package (see
design system doc for why).

## Screenshots captured and reviewed this session

Captured via a throwaway Playwright script against `scripts/e2e-server.ts` (not committed —
deleted after use), at 360/375/390/430/768/1024/1280/1440px for Home, plus targeted shots for the
desktop sidebar, mobile bottom nav (viewport-only, not fullPage — see note below), the farm
switcher open state, the farm operating-center page, Tasks, Money, Market, the onboarding/setup
flow, and an empty-state example. Found and fixed from these: the Needs-Attention "all clear"
state was using warning-amber colors (fixed to a neutral/sage clear state), the progressive-
disclosure "More details" panel on forms looked like a text input (added a chevron marker), and
the onboarding "Automation" step's optional-card background was too close to the page background
to read clearly (changed to a white card). One thing that looked like a bug and wasn't: Playwright
`fullPage` screenshots duplicate/mis-place `position:fixed`/`sticky` elements (the bottom nav and
topbar) mid-page in the stitched image — confirmed via a viewport-only (non-fullPage) screenshot
that the real interactive behavior is correct (nav stays pinned to the viewport). This is a
capture artifact, not a shipped bug — worth knowing if screenshots are re-captured for further
review, so it isn't mistaken for a regression.

## What this handoff does NOT cover

Sensor API, Survey123, Resend, OTP, team billing, external marketplace integrations, AI features,
camera inference — none implemented, per the explicit constraint. No DB security/RLS/ledger/auth/
Supabase architecture changes — the only server-side changes are the two `src/domain/tasks.ts` /
`src/server/tasks.ts` view-filter additions (`today`/`upcoming`), which are query-shape changes to
support the new Task view tabs, not authorization/security changes; they were exercised end-to-end
by the existing `tasks.spec.ts` e2e test with no change to who can see or do what.
