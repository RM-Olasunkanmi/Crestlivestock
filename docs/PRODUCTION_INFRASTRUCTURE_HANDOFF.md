# Production Infrastructure Handoff

Session date: 2026-09-13. Continues directly from `docs/STORAGE_AND_SPATIAL_UI_HANDOFF.md`. Mission:
close the remaining infrastructure gaps that block treating this system as deployment-ready --
real Supabase Storage, a GitHub remote and first CI run, backup/restore, structured observability,
password reset, hosted browser verification, sensor/PostGIS scale evidence, and a final honest
production-readiness audit. Explicitly not a session for new product features.

## Starting State

Per `docs/STORAGE_AND_SPATIAL_UI_HANDOFF.md`: local git repo on `main`, 5 commits, no remote; real
Supabase staging with PostGIS 3.3.7; migrations 001-012; 133 hosted / 128 local tests passing; 11
browser journeys passing; pen capture storage code-complete but never verified against a real
provider; no CI run had ever executed on any commit.

**This session's environment differs from the one that wrote that document**: this machine had no
`git` binary anywhere on disk, no `winget`, and no `pg_dump`/`pg_restore`. All three gaps were either
resolved or worked around this session; see below.

## Real Supabase Storage

**Still not verified against a real bucket -- unchanged blocker.** Checked twice this session
(start and mid-session): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `PEN_CAPTURE_BUCKET` remain
absent from both `.env.local` and `.env.staging.local`. Supabase MCP `list_projects` returns only two
unrelated projects (`wwmlcreroanokrmekmpe`, `ryfjfavaszwopxrwbwrx`) -- the Crest Livestock project
(`upllftxmmlrojewlptkv`) is still not reachable through this session's Supabase MCP connection. The
user was asked directly during this session and had not yet supplied credentials as of this
document's writing. **Do not read anything in this document as claiming real Storage works.**

## Private Bucket

Not created; not verified. Same blocker as above -- no credentials, no MCP reach. See
`docs/PEN_CAPTURE_STORAGE.md` for the exact creation steps once access exists.

## Storage Security

Unchanged from the prior session: cross-tenant, forged-path, and MIME/size checks are all still
enforced in code and covered by `tests/captures.test.ts` (server-derived object keys, private bucket
only, signed URL re-verifies organization membership, MIME allowlist + 15MB cap server-side, `z.uuid()`
rejects path-traversal-shaped `penId`). None of this was re-verified against a real bucket this
session -- only against the local fake storage server from the prior session, which this session did
not touch.

## GitHub Remote

`git` was not installed anywhere on this machine at the start of this session -- confirmed via
`where.exe git`, checked every common install path, and no `winget` either. Downloaded and silently
installed Git for Windows 2.47.1 directly (`Git-2.47.1-64-bit.exe` from the official
git-for-windows GitHub release, `/VERYSILENT`), added it to the user `PATH` persistently, and
configured `user.name`/`user.email` (using the account email on file). Confirmed the existing local
repo, its 5 commits and clean working tree were untouched by the missing binary -- `.git/` had been
there all along, just unusable without the executable.

**Pushed successfully.** The org target (`spatial-crest-ltd/Crestlivestock`) was abandoned after
three fine-grained PATs in a row (two against the org repo, one fresh one against a personal-account
repo used as a control) all returned the identical `remote: Write access to repository not granted` /
HTTP 403 -- the control attempt against the user's own personal repo proved the underlying account/
org-policy access was not the issue, it was consistently a fine-grained-PAT Contents-permission gap.
Switched to a **classic** PAT (single `repo` scope checkbox, no per-permission dropdowns to miss)
against a new empty repo the user created under their personal account,
`https://github.com/RM-Olasunkanmi/Crestlivestock.git`. That push succeeded immediately
(`main -> main`, new branch). `origin` was updated to this URL.

Every token used was embedded in a one-off remote URL for a single push command, never stored in
`origin`, and discarded from this session's memory afterward -- except one avoidable slip: the
successful push used `git push ... -u`, which set `branch.main.remote` to the token-embedded URL
itself, briefly writing the classic PAT in plaintext into `.git/config`. Caught and fixed
immediately in the same turn (`git config branch.main.remote origin`, confirmed no `ghp_`/token
string remains anywhere under `.git/config`) -- the token never left this local machine and was
never committed, but it did touch disk locally for a few minutes before cleanup. The user may want
to revoke and regenerate that classic PAT out of caution even though the exposure window was local
and brief.

## CI First Run

**Executed, and passed.** The push to `RM-Olasunkanmi/Crestlivestock` triggered
`.github/workflows/foundation.yml`'s "Foundation checks" workflow for the first time this repository
has ever run CI, on any commit, ever. Run #1, on commit `3ee7980` (the push HEAD at that point) --
user-confirmed green checkmark (all steps: dependency install, `npm audit`, typecheck, lint, PGlite +
disposable-Postgres-container test runs, migration, PostGIS-in-CI verification, seed, runtime-role
provisioning and adversarial test, production build, Playwright install, full e2e suite). This session
did not independently inspect each step's log (the repo is private and this session has no stored
GitHub credential after clearing the PAT per its own handling policy) -- confirmed only via the
user's report of a green checkmark on the run. The workflow itself is unchanged this session:
disposable `postgis/postgis:16-3.4` container, no staging secrets, matching the mission's explicit
"CI must not use staging secrets" requirement already.

## Backup

Supabase's actual backup/PITR plan tier for `upllftxmmlrojewlptkv` was **not checked** this session
-- no dashboard/API access (same MCP-reachability gap as Storage). Do not assume automatic backups
or PITR are enabled; verify from the Supabase dashboard (Settings -> Database -> Backups) once
access exists.

**Logical backup: performed, with a caveat.** No `pg_dump`/`pg_restore` binary exists on this machine
(`where.exe pg_dump` found nothing, no install path found). Wrote `scripts/logical-backup.ts`, a
Node/`pg`-based substitute: introspects `information_schema`, topologically orders tables by foreign
key so a plain sequential restore never violates one, and emits INSERT statements. Run against real
hosted Supabase staging (`MIGRATION_DATABASE_URL`): **25 tables, 12,290 rows, ~8.8MB**, written to
this session's scratchpad directory (outside the repo, never committed, never printed). Verified
structurally: correct table/row-count header comments, valid `BEGIN`/`COMMIT` wrapping, well-formed
INSERT statements at head and tail of the file.

**This is explicitly not a drop-in pg_dump/pg_restore replacement** -- no custom-format output, no
large-object handling, and one caveat that matters for restore: `spatial_ref_sys` (8,500 of the
12,290 rows) is a PostGIS system table that `CREATE EXTENSION postgis` auto-populates on a fresh
database; restoring its dumped rows verbatim into an already-migrated target would hit primary-key
conflicts. Exclude that table's INSERT statements (or restore into a database without PostGIS
extension already created) if this file is ever actually restored.

## Restore Rehearsal

**Not performed -- classified UNVERIFIED, per the mission's own explicit fallback instruction for
exactly this situation.** No disposable Postgres/Supabase target was available this session: no local
PostgreSQL server, no second Supabase project, and creating one via the Supabase MCP
(`create_project`) is a billed action requiring explicit cost confirmation that was not sought this
session (out of scope to create without asking first). The dump itself was created and structurally
validated (see Backup above); it has never actually been loaded into any database. Do not claim
restore readiness. **Exact next step**: either (a) the user authorizes creating a disposable Supabase
project for a real restore rehearsal (cost-confirmed first), or (b) a local disposable PostgreSQL
instance becomes available in this environment.

## Storage Recovery

Undetermined, unchanged from the prior session's own note: whether Supabase Storage object backups
are covered by the project's backup mechanism was not checked (same dashboard-access gap). Document
only; do not assume either way.

## Structured Logging

**Implemented.** `src/server/observability.ts`: `logEvent(event, fields)` writes one structured JSON
line to stdout per event -- no new logging dependency, no new database table (data the app itself
needs to query back gets a table; operator-facing log lines do not, per the mission's own instruction
not to add one "simply because logs exist"). `logActionFailure(scope, error, fields)` logs a
sanitized error type (constructor name only -- never message or stack, which can carry connection
strings or file paths) and returns a short id shown back to the user next to a generic error message,
so a bug report ("it failed, ref abc12345") can be connected to exactly one server log line without a
tracing system.

Wired into every server action's catch-all error handler (`auth-actions.ts`, `capture-actions.ts`,
`actions.ts`, `task-actions.ts`), replacing bare `console.error` calls. Explicit success/failure
events added for: login attempts (outcome + duration, never the email or password), password reset
request/completion (outcome, user id when known), and capture uploads (outcome, pen id, byte length,
duration). Never logs passwords, hashes, session tokens, the Supabase service key, signed storage
URLs or raw cookies -- checked line-by-line in `observability.ts`, `auth.ts`, `capture-actions.ts`.

## Health Check

`GET /api/health` (previously a bare DB-reachability check) now also reports **migrations**
(`current`/`pending`, comparing `schema_migrations` row count against the number of `.sql` files in
`db/migrations/`) and **storage** (`configured`/`unconfigured`, a config-presence check only -- no
network call to Supabase on every health hit). Returns only coarse statuses (`ok`/`degraded`,
`ok`/`unavailable`, `current`/`pending`/`unknown`, `configured`/`unconfigured`) -- never a hostname,
credential, SQL error message or bucket name, since this route is unauthenticated and must not become
a reconnaissance tool. Unhealthy states (db down, or migrations pending) return HTTP 503.

## Error Boundaries

Reviewed, not restructured: storage failure (`StorageConfigError`), DB/domain failure
(`DomainError`), authorization failure (`AuthError`/`AuthorizationError`) and Zod validation failure
were already distinct, user-safe-message branches in every action's `describe()`/`fail()` helper
before this session; this session's only change was upgrading the final catch-all
(previously-unclassified) branch of each to log structurally and surface a request id, per
Structured Logging above.

## Password Reset

**Implemented and verified against both PGlite and real hosted Supabase staging.** Migration 013
adds `password_reset_tokens` (global, no RLS -- matches `users`/`login_attempts`: no tenant data,
only the trusted server queries it) storing only a SHA-256 hash of each token, never the raw value.
Since `users` has no `UPDATE` grant for `crest_app` (by design, migration 003), a narrow
`SECURITY DEFINER reset_user_password(user_id, new_hash)` function is the only path that can change a
password -- same pattern as `create_organization_with_owner`/`resolve_active_membership`.

`requestPasswordReset()` / `resetPassword()` in `src/server/auth.ts`:
- Tokens are single-use (1-hour expiry) and every other outstanding token for a user is invalidated
  the moment one is successfully used -- an older leaked reset link stops working once the password
  actually changes.
- The caller-facing response is identical whether the email exists, is rate-limited, or a token was
  actually issued (`requestPasswordResetAction` always returns the same generic message) -- no
  account-enumeration oracle.
- Rate limited to 5 requests/hour/account (checked against `password_reset_tokens.created_at` for
  that user, so an unknown email costs one cheap `SELECT` and nothing else).

New UI: `/forgot-password`, `/reset-password/[token]`, linked from `/login`.

Verified: `tests/password-reset-database.test.ts` (round-trip password change, unknown-email
non-enumeration, already-used token rejected, forged token rejected, invalidation of sibling tokens,
rate limit) and `tests/auth-domain.test.ts` (new Zod schemas) -- both pass against local PGlite
**and** against real hosted Supabase staging (migration 013 applied there; full hosted suite run
green, see Tests below).

## Email Adapter

**Implemented as a boundary, not a working delivery mechanism.** `src/server/mail.ts` defines a small
`Mailer` interface (`sendPasswordReset`, `sendInvitation`). The only implementation today is
`DevMailer`, which logs what would have been sent and records it in-memory for tests -- it never
makes a network call. `configuredMailer()` always returns `DevMailer` because no SMTP/HTTP email
provider credentials exist in this environment. **Real email delivery remains explicitly unverified
and unbuilt** -- this is disclosed in the module's own comments, not silently implied to work. Adding
a real provider later means implementing one more `Mailer` and switching `configuredMailer()`; no
caller changes.

## Invitations

**Not changed this session**, per the mission's own "improve only if it can be done safely" framing
and its higher-stated priority order (this session's time went to Storage/Git/backup/observability/
password-reset first). The existing invite flow (`docs/AUTHORIZATION_MODEL.md`'s "invitee must
already have an account" limitation) is unchanged. `Mailer.sendInvitation` exists in the new
interface for a future email-based invite flow but nothing calls it yet.

## Hosted E2E

**Not attempted this session.** Phase 6 (login -> pen -> upload -> sensor -> task -> worker journey
against real hosted Postgres + real Storage) requires real Storage credentials, which remain absent
(see Real Supabase Storage above). The local Playwright suite (PGlite + fake storage server) was
re-run this session to confirm the login-page change (new "Forgot your password?" link) and two new
routes did not regress the existing 11 journeys -- see Browser Tests below for the actual result.

## Telemetry Scale Test

**Not attempted this session.** Deferred behind the higher-priority, currently-blocked-or-in-progress
phases (Storage, Git/CI, backup, observability, password reset all took priority per the mission's
explicit ordering). Flagged as open, not silently skipped, exactly as the prior two sessions flagged
it.

## PostGIS Scale Test

**Not attempted this session.** Same reasoning as Telemetry Scale Test above. The prior session's
finding stands unchanged: `farm_geo_features`'s GiST index is not yet selected by the planner at the
current row count (21 rows in the real staging project, per this session's own backup row-count
output above) -- correct planner behavior at this scale, not a defect.

## Security Review

Focused, not exhaustive, and constrained by the same credential gaps as everything storage-related:
- **Storage**: unchanged from the prior session (cross-tenant/forged-path/MIME/size checks still
  enforced in code, still only verified against the fake server -- see Storage Security above).
  Nothing in Phase 9's storage-adversarial list (public access, forged key, expired/revoked signed
  URL, object enumeration, MIME spoofing against the *real* provider) was newly verified this session
  -- there is still no real bucket to test against.
- **Authentication**: password-reset-specific adversarial cases newly verified this session (used
  token, forged token, rate limit, non-enumeration, sibling-token invalidation -- see Password Reset
  above, both locally and against real hosted staging). Lockout-bypass-via-capitalization/whitespace
  and session-behavior-after-password-reset from the mission's Phase 9 list were **not** separately
  tested this session; `authenticate()` already normalizes email via `.trim().toLowerCase()` before
  every lookup (unchanged code, not newly verified this session).
- **Spatial**: unchanged from the prior session; not re-tested since no spatial-entry code changed
  this session.

## Migrations

Before: 12 (`001_foundation.sql` .. `012_login_throttling.sql`). After: **13** --
`013_password_reset_tokens.sql` added. 001-012 untouched. Applied and verified against real hosted
Supabase staging (checksums verified via `npm run db:migrate` output, not merely assumed).

## Tests

Before (per the prior handoff): 133 passed / 0 failed hosted, 128 passed / 5 skipped local.
After:
- **Local (PGlite): 136 passed / 5 skipped** (+8 net new: 6 password-reset-database tests, 2
  password-reset schema tests in `auth-domain.test.ts`; `database.test.ts`'s migration-count
  assertion updated 12 -> 13).
- **Hosted (real Supabase staging, `TEST_DATABASE_URL` + `RUNTIME_DATABASE_URL`): 141 passed / 0
  failed**, ~675s -- consistent with the previously-documented pooler-latency characteristic, not a
  regression. This is a genuinely fresh, real run against the real hosted database this session (not
  reused from a prior session's report): migration 013 was applied to staging first, then the full
  suite executed there.

## Browser Tests

Before: 11 Playwright journeys passing (prior session's baseline). This session touched
`src/app/login/page.tsx` (added a "Forgot your password?" link) and added two new routes
(`/forgot-password`, `/reset-password/[token]`) -- rebuilt (`next start` serves the last build, not
live source, per the prior session's own documented gotcha) and re-ran the full local suite.
**Result: 11 passed, 0 failed, ~1.5 minutes** -- no regression from this session's changes. No new
journey was added this session (the mission's Phase 6 hosted journey needs real Storage credentials,
still unavailable -- see Hosted E2E above).

## Performance

Not separately profiled this session beyond what Tests above already shows (hosted suite duration,
consistent with prior sessions). Telemetry/PostGIS scale-specific performance work (Phases 7-8) was
not attempted -- see those sections above.

## Production Readiness Matrix

| Area | Status | Evidence |
| --- | --- | --- |
| Database (hosted Postgres/PostGIS) | GREEN | Real Supabase staging, migrations 001-013 applied and checksum-verified, hosted suite 141/141 |
| Migrations | GREEN | 13 applied, checksums verified against real staging this session |
| RLS | GREEN | Unchanged, enforced tenant-scope policies on every domain table; re-exercised by this session's hosted suite |
| Auth | GREEN | Session cookies, capability matrix, login throttling all unchanged and re-verified hosted this session |
| Password recovery | YELLOW | Token flow fully implemented and verified (local + hosted); real email delivery is explicitly unbuilt (DevMailer only) |
| Rate limiting | GREEN | Login lockout (prior session) + password-reset rate limit (this session), both hosted-verified |
| Git | GREEN | Git installed, remote configured, pushed successfully to `RM-Olasunkanmi/Crestlivestock` |
| CI | GREEN | First-ever run (run #1) completed with a green checkmark, user-confirmed |
| Backups | YELLOW | Logical dump performed and structurally validated against real staging; native Supabase backup/PITR tier unchecked (no dashboard access) |
| Restore | RED | Never actually rehearsed -- no disposable target available this session |
| Storage | RED | Still no real bucket/credentials; only ever verified against a local fake server |
| Logging | GREEN | Structured JSON events + request-correlation ids newly implemented this session |
| Health monitoring | GREEN | `/api/health` now reports db/migrations/storage, safely |
| Tests (unit/integration) | GREEN | 141/141 hosted, 136/141 local (5 expected skips) |
| Browser tests | GREEN | 11/11 passed after rebuild, no regression from this session's UI changes |
| Spatial | GREEN | Unchanged, PostGIS-backed, hosted-verified in prior sessions |
| Sensor ingestion | GREEN | Unchanged, functionally verified; scale/perf evidence still missing (see PostGIS/Telemetry Scale Test) |
| Performance at scale | RED | Neither telemetry nor PostGIS scale test attempted this or prior sessions |
| Mobile field experience | YELLOW | Structurally verified at 375px only; no real device tested, unchanged from prior sessions |

## Known Issues

- This session's environment had no `git`, no `winget`, and no `pg_dump`/`pg_restore` -- all
  resolved or worked around (Git installed directly; logical backup substituted for pg_dump); the
  next session on a *different* machine should not assume these are permanently fixed.
- The hosted `npm test` run took ~675s -- consistent with the prior sessions' documented pooler
  latency, not a new regression.
- `spatial_ref_sys` in the logical backup dump must be excluded on any real restore (PostGIS
  auto-populates it) -- see Backup above.

## Unverified Areas

- Real Supabase Storage (bucket creation, upload/retrieve round-trip, all Phase 1/9 adversarial
  cases) -- still no credentials or MCP reach.
- CI actually running -- blocked on the git push credential.
- Restore rehearsal -- dump created and validated, never actually loaded into a database.
- Supabase's native backup/PITR plan tier and Storage-object backup coverage -- no dashboard access.
- Real email delivery for password reset/invitations.
- Hosted E2E (real Postgres + real Storage browser journey) -- blocked on Storage credentials.
- Telemetry and PostGIS scale/performance tests (Phases 7-8) -- not attempted, three sessions running.
- Broader Phase-9 adversarial security pass requiring a real storage bucket.
- Mobile camera-capture UX on a real device.

## Production Blockers

1. **No real Storage credentials or Supabase MCP project access.** Needs
   `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/`PEN_CAPTURE_BUCKET` or MCP access to
   `upllftxmmlrojewlptkv` from the user.
2. **No restore rehearsal.** Needs either a cost-confirmed disposable Supabase project or a local
   disposable PostgreSQL instance.
3. **No real email delivery.** Password reset and invitations both need a real provider.
4. **No telemetry/PostGIS scale evidence**, three sessions running.
5. **Git/CI are resolved** (see GitHub Remote / CI First Run above) but the repo now lives under a
   personal account (`RM-Olasunkanmi/Crestlivestock`), not the originally-intended
   `spatial-crest-ltd` organization -- if organization ownership is still wanted, that is a separate
   GitHub-side transfer, not a code or infrastructure task.

## Exact Next Engineering Task

Git/CI are now done (see above). The moment Storage credentials or MCP access exist, run the real
round-trip + adversarial list from `docs/STORAGE_AND_SPATIAL_UI_HANDOFF.md`'s "Exact Next Task"
against the real bucket -- this also unblocks the Phase 6 hosted E2E journey. Second: ask the user
whether to cost-confirm a disposable Supabase project for an actual restore rehearsal, or wait for a
local disposable Postgres to become available. Third: telemetry and PostGIS scale tests remain
entirely unattempted across three sessions now and should be picked up once the above are clear.

## Important Files

- `src/server/observability.ts` -- new structured logging.
- `src/app/api/health/route.ts` -- expanded health check.
- `db/migrations/013_password_reset_tokens.sql`, `src/server/mail.ts`, `src/server/auth.ts`
  (`requestPasswordReset`/`resetPassword`) -- password reset.
- `src/app/forgot-password/`, `src/app/reset-password/[token]/` -- new UI.
- `scripts/logical-backup.ts` -- pg_dump substitute; output stored outside the repo.
- `tests/password-reset-database.test.ts` -- new integration coverage.
